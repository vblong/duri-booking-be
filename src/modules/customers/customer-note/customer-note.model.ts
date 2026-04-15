import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface CustomerNoteAttributes {
    id: number;
    customerId: number;
    employeeId: string;
    content: string;
}

export type CustomerNoteCreationAttributes = Optional<
    CustomerNoteAttributes,
    "content" | "employeeId" | "id"
>;

export class CustomerNote
    extends Model<CustomerNoteAttributes, CustomerNoteCreationAttributes>
    implements CustomerNoteAttributes {
    declare id: number;
    declare customerId: number;
    declare employeeId: string;
    declare content: string;
}

export function defineCustomerNote(sequelize: Sequelize) {
    return CustomerNote.init(
        {
            id: {
                type: DataTypes.BIGINT,
                autoIncrement: true,
                primaryKey: true,
            },
            content: {
                type: DataTypes.TEXT,
                allowNull: true,
            },
            customerId: {
                type: DataTypes.BIGINT,
                allowNull: false,
                references: {
                    model: "customer",
                    key: "id",
                },
                onDelete: "CASCADE",
            },
            employeeId: {
                type: DataTypes.CHAR(36),
                allowNull: true,
                references: {
                    model: "user",
                    key: "id",
                },
                onDelete: "SET NULL",
            },
        },
        {
            sequelize,
            tableName: "customer_note",
            modelName: "CustomerNote",
            timestamps: true,
        },
    );
}
