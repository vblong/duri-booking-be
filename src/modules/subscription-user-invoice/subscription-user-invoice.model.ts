import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface SubscriptionUserInvoiceAttributes {
    id: number;
    userId: string;
    stripe_invoice_id: string;
    stripe_subscription_id: string;
    invoice_number: string;
    status: string;
    currency: string;
    amount_paid: number;
    hosted_invoice_url: string;
    invoice_pdf_url: string;
    period_start: number;
    period_end: number;
    createdAt?: Date;
}

export type SubscriptionUserInvoiceCreationAttributes = Optional<
    SubscriptionUserInvoiceAttributes,
    "id" | "createdAt"
>;

export class SubscriptionUserInvoice
    extends Model<
        SubscriptionUserInvoiceAttributes,
        SubscriptionUserInvoiceCreationAttributes
    >
    implements SubscriptionUserInvoiceAttributes {
    declare id: number;
    declare userId: string;
    declare stripe_invoice_id: string;
    declare stripe_subscription_id: string;
    declare invoice_number: string;
    declare status: string;
    declare currency: string;
    declare amount_paid: number;
    declare hosted_invoice_url: string;
    declare invoice_pdf_url: string;
    declare period_start: number;
    declare period_end: number;
    declare createdAt?: Date;
}

export function defineSubscriptionUserInvoice(sequelize: Sequelize) {
    return SubscriptionUserInvoice.init(
        {
            id: {
                type: DataTypes.BIGINT,
                autoIncrement: true,
                primaryKey: true,
            },
            userId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "user",
                    key: "id",
                },
                onDelete: "SET NULL",
                onUpdate: "CASCADE",
            },
            stripe_invoice_id: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            stripe_subscription_id: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            invoice_number: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            currency: {
                type: DataTypes.STRING,
                allowNull: false,
                defaultValue: "EUR",
            },
            amount_paid: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },
            hosted_invoice_url: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            invoice_pdf_url: {
                type: DataTypes.STRING,
                allowNull: false,
            },
            period_start: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },
            period_end: {
                type: DataTypes.INTEGER,
                allowNull: false,
            },
            status: {
                type: DataTypes.STRING,
                allowNull: false,
            },
        },
        {
            sequelize,
            modelName: "SubscriptionUserInvoice",
            tableName: "subscription_user_invoice",
            timestamps: true,
        },
    );
}
