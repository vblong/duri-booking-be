import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export enum NotificationChannel {
    EMAIL = "email",
    SMS = "sms",
    WHATSAPP = "whatsapp",
    PUSH_NOTIFICATION = "push_notification",
}

export enum NotificationEventType {
    BOOKING_NEW = "booking.new",
    BOOKING_NEW_OWNER = "booking.new.owner",
    BOOKING_RESCHEDULED = "booking.rescheduled",
    BOOKING_RESCHEDULED_OWNER = "booking.rescheduled.owner",
    BOOKING_CANCELLED = "booking.cancelled",
    BOOKING_CANCELLED_OWNER = "booking.cancelled.owner",
    BOOKING_CHANGED = "booking.changed",
}

export interface NotificationPreferencesAttributes {
    id: number;
    userId: string;
    studioId: string | null;
    channel: NotificationChannel;
    enabled: boolean;
    event: NotificationEventType;
}

export type NotificationPreferencesCreationAttributes = Optional<
    NotificationPreferencesAttributes,
    "id"
>;

export class NotificationPreferences
    extends Model<
        NotificationPreferencesAttributes,
        NotificationPreferencesCreationAttributes
    >
    implements NotificationPreferencesAttributes {
    declare id: number;
    declare userId: string;
    declare studioId: string | null;
    declare channel: NotificationChannel;
    declare enabled: boolean;
    declare event: NotificationEventType;
}

export function defineNotificationPrerences(sequelize: Sequelize) {
    return NotificationPreferences.init(
        {
            id: {
                type: DataTypes.BIGINT,
                autoIncrement: true,
                primaryKey: true,
            },
            userId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: {
                    model: "user",
                    key: "id",
                },
                onDelete: "CASCADE",
                onUpdate: "CASCADE",
            },
            studioId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "studio",
                    key: "id",
                },
                onDelete: "CASCADE",
                onUpdate: "CASCADE",
            },
            channel: {
                type: DataTypes.ENUM(...Object.values(NotificationChannel)),
                allowNull: false,
            },
            enabled: {
                type: DataTypes.BOOLEAN,
                defaultValue: true,
            },
            event: {
                type: DataTypes.ENUM(...Object.values(NotificationEventType)),
                allowNull: false,
            },
        },
        {
            sequelize,
            modelName: "NotificationPreferences",
            tableName: "notification_preferences",
            timestamps: true,
        },
    );
}
