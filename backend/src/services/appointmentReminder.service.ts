import cron, { ScheduledTask } from "node-cron";
import { IAppointmentRepository } from "../repositories/interfaces/IAppointmentRepository";
import { IScheduleRepository } from "../repositories/interfaces/ISchedule.repository";
import { NotificationService } from "./notification.service";
import { socketService } from "./socket.service";
import { ILoggerService } from "./interfaces/ILogger.service";
import { APPOINTMENT_STATUS, NOTIFICATION_TYPES } from "../constants/constants";
import { toZonedTime, fromZonedTime } from "date-fns-tz";
import { differenceInMinutes, startOfDay, endOfDay } from "date-fns";
import { parseAppointmentTime } from "../utils/time.util";
import { IAppointmentPopulated } from "../types/appointment.type";
import { IUserDocument } from "../types/user.type";

export class AppointmentReminderService {
    private _appointmentRepository: IAppointmentRepository;
    private _scheduleRepository: IScheduleRepository;
    private _notificationService: NotificationService;


    private _cronJob: ScheduledTask | null = null;
    private readonly _timezone = "Asia/Kolkata";

    constructor(
        appointmentRepository: IAppointmentRepository,
        scheduleRepository: IScheduleRepository,
        notificationService: NotificationService,
        private _logger: ILoggerService
    ) {
        this._appointmentRepository = appointmentRepository;
        this._scheduleRepository = scheduleRepository;
        this._notificationService = notificationService;
    }

    start() {
        this._cronJob = cron.schedule("* * * * *", async () => {
            await this._checkUpcomingAppointments();
        });

        cron.schedule("*/5 * * * *", async () => {
            await this._cleanupPendingAppointments();
        });

        this._logger.info("Appointment reminder service started with timezone: " + this._timezone);
    }

    stop() {
        if (this._cronJob) {
            this._cronJob.stop();
            this._logger.info("Appointment reminder service stopped");
        }
    }

    private async _cleanupPendingAppointments() {
        try {
            const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

            const { appointments: pendingAppointments } = await this._appointmentRepository.findAll({
                status: APPOINTMENT_STATUS.PENDING,
                startDate: undefined,
                endDate: fiveMinutesAgo
            }, 0, 1000);

            if (pendingAppointments.length > 0) {
                this._logger.info(`Found ${pendingAppointments.length} abandoned pending appointments causing slot blockage. Cleaning up...`);

                let deletedCount = 0;
                for (const appt of pendingAppointments) {

                    if (appt.slotId && appt.doctorId) {
                        const startTime = parseAppointmentTime(appt.appointmentTime);
                        await this._scheduleRepository.updateSlotBookedStatus(
                            appt.doctorId?._id?.toString() || appt.doctorId?.toString() || '',
                            appt.slotId,
                            false,
                            new Date(appt.appointmentDate),
                            startTime
                        );
                        this._logger.info(`Released slot ${appt.slotId} for abandoned appointment ${appt._id}`);
                    }
                    await this._appointmentRepository.deleteById(appt._id.toString());
                    deletedCount++;
                }

                this._logger.info(`Successfully cleaned up ${deletedCount} abandoned appointments.`);
            }
        } catch (error) {
            this._logger.error("Error cleaning up pending appointments", error);
        }
    }

    private async _checkUpcomingAppointments() {
        try {

            const now = new Date();
            const nowInIST = toZonedTime(now, this._timezone);


            const startOfToday = startOfDay(nowInIST);
            const endOfToday = endOfDay(nowInIST);

            const appointments = await this._appointmentRepository.findWithPopulate({
                appointmentDate: {
                    $gte: fromZonedTime(startOfToday, this._timezone),
                    $lte: fromZonedTime(endOfToday, this._timezone)
                },
                status: APPOINTMENT_STATUS.CONFIRMED,
                $or: [
                    { reminderSent: { $ne: true } },
                    { startNotificationSent: { $ne: true } }
                ]
            }, "doctorId") as unknown as IAppointmentPopulated[];

            this._logger.debug(`Found ${appointments.length} confirmed appointments for today to check in ${this._timezone}.`);

            for (const appointment of appointments) {
                const timeParts = appointment.appointmentTime.split("-");
                if (timeParts.length === 0) continue;

                const startTimeStr = timeParts[0].trim();
                const [hours, minutes] = startTimeStr.split(":").map(Number);


                const appDateInIST = toZonedTime(new Date(appointment.appointmentDate), this._timezone);


                const appStartInIST = new Date(
                    appDateInIST.getFullYear(),
                    appDateInIST.getMonth(),
                    appDateInIST.getDate(),
                    hours,
                    minutes,
                    0,
                    0
                );


                const minutesDiff = differenceInMinutes(appStartInIST, nowInIST);

                this._logger.debug(`Checking appointment ${appointment.customId}:`, {
                    nowInIST: nowInIST.toLocaleTimeString('en-US', { timeZone: this._timezone }),
                    appStartInIST: appStartInIST.toLocaleTimeString('en-US', { timeZone: this._timezone }),
                    minutesUntilStart: minutesDiff
                });


                if (minutesDiff > 4 && minutesDiff <= 6 && !appointment.reminderSent) {
                    await this._sendNotification(appointment, NOTIFICATION_TYPES.WARNING, {
                        title: "Appointment Starting Soon!",
                        message: `Your appointment #${appointment.customId} is starting in 5 minutes.`,
                    });
                    await this._appointmentRepository.updateById(appointment._id.toString(), { reminderSent: true });


                    const doctorDoc = appointment.doctorId;
                    const doctorUserId = doctorDoc?.userId ? (typeof doctorDoc.userId === 'object' ? (doctorDoc.userId as IUserDocument)._id?.toString() || doctorDoc.userId.toString() : String(doctorDoc.userId)) : undefined;
                    const patientId = (typeof appointment.patientId === 'object' && appointment.patientId !== null ? appointment.patientId._id.toString() : String(appointment.patientId || '')) || '';

                    const reminderPayload = {
                        appointmentId: appointment._id.toString(),
                        customId: appointment.customId,
                        appointmentTime: appointment.appointmentTime,
                        appointmentDate: appointment.appointmentDate,
                        minutesUntilStart: 5,
                        type: '5min_reminder'
                    };

                    if (doctorUserId) {
                        socketService.emitToUser(doctorUserId, 'appointment-reminder-5min', reminderPayload);
                    }
                    socketService.emitToUser(patientId, 'appointment-reminder-5min', reminderPayload);

                    this._logger.info(`5-minute reminder modal triggered via socket for appointment ${appointment.customId}`);
                }


                if (minutesDiff <= 0 && minutesDiff >= -2 && !appointment.startNotificationSent) {
                    await this._sendNotification(appointment, NOTIFICATION_TYPES.SUCCESS, {
                        title: "Consultation Ready!",
                        message: `Your appointment #${appointment.customId} is starting now. You can join the session.`,
                        type: "appointment_started"
                    });
                    await this._appointmentRepository.updateById(appointment._id.toString(), { startNotificationSent: true });


                    const doctorDoc = appointment.doctorId;
                    const doctorUserId = doctorDoc?.userId ? (typeof doctorDoc.userId === 'object' ? (doctorDoc.userId as IUserDocument)._id?.toString() || doctorDoc.userId.toString() : String(doctorDoc.userId)) : undefined;
                    const patientId = (typeof appointment.patientId === 'object' && appointment.patientId !== null ? appointment.patientId._id.toString() : String(appointment.patientId || '')) || '';

                    const readyPayload = {
                        appointmentId: appointment._id.toString(),
                        customId: appointment.customId,
                        appointmentTime: appointment.appointmentTime,
                        appointmentDate: appointment.appointmentDate,
                        appointmentType: appointment.appointmentType,
                        isLive: true,
                        type: 'appointment_ready'
                    };

                    if (doctorUserId) {
                        socketService.emitToUser(doctorUserId, 'appointment-ready', readyPayload);
                    }
                    socketService.emitToUser(patientId, 'appointment-ready', readyPayload);

                    this._logger.info(`Join Now button triggered via socket for appointment ${appointment.customId}`);
                }
            }
        } catch (error) {
            this._logger.error("Error checking upcoming appointments with timezone logic", error);
        }
    }

    private async _sendNotification(appointment: IAppointmentPopulated, type: "warning" | "success" | "info" | "error", data: { title: string; message: string; type?: string }) {
        const reminderData = {
            ...data,
            appointmentId: appointment._id.toString(),
            customId: appointment.customId,
            type: (data.type || type) as "warning" | "success" | "info" | "error"
        };

        const doctorDoc = appointment.doctorId;
        const doctorUserId = doctorDoc?.userId ? (typeof doctorDoc.userId === 'object' ? (doctorDoc.userId as IUserDocument)._id?.toString() || doctorDoc.userId.toString() : String(doctorDoc.userId)) : undefined;
        const patientId = (typeof appointment.patientId === 'object' && appointment.patientId !== null ? appointment.patientId._id.toString() : String(appointment.patientId || '')) || '';

        if (doctorUserId) {

            await this._notificationService.notify(patientId, reminderData);
            await this._notificationService.notify(doctorUserId, reminderData);


            socketService.sendReminder(patientId, reminderData);
            socketService.sendReminder(doctorUserId, reminderData);

            this._logger.info(`Notification sent for appointment ${appointment.customId}: ${data.title}`);
        }
    }
}




