import { DataTypes, Model, Optional, Sequelize } from "sequelize";

export interface StudioRoleAttributes {
    id: string;
    studioId: string;
    name: string;
    slug: string;
    description?: string | null;
    isDefault: boolean;
    isSystem: boolean;
    createdAt?: Date;
    updatedAt?: Date;
}

export type StudioRoleCreationAttributes = Optional<
    StudioRoleAttributes,
    "id" | "description" | "isDefault" | "isSystem" | "createdAt" | "updatedAt"
>;

export class StudioRole
    extends Model<StudioRoleAttributes, StudioRoleCreationAttributes>
    implements StudioRoleAttributes {
    declare id: string;
    declare studioId: string;
    declare name: string;
    declare slug: string;
    declare description?: string | null;
    declare isDefault: boolean;
    declare isSystem: boolean;
    declare createdAt?: Date;
    declare updatedAt?: Date;
}

export function defineStudioRole(sequelize: Sequelize) {
    return StudioRole.init(
        {
            id: {
                type: DataTypes.UUID,
                defaultValue: DataTypes.UUIDV4,
                primaryKey: true,
            },
            studioId: {
                type: DataTypes.CHAR(36),
                allowNull: false,
                references: { model: "studio", key: "id" },
                onDelete: "CASCADE",
                onUpdate: "CASCADE",
            },
            name: { type: DataTypes.STRING(100), allowNull: false },
            slug: { type: DataTypes.STRING(100), allowNull: false },
            description: { type: DataTypes.TEXT, allowNull: true },
            isDefault: {
                type: DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },
            isSystem: {
                type: DataTypes.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },
        },
        {
            sequelize,
            modelName: "StudioRole",
            tableName: "studio_role",
            timestamps: true,
            indexes: [{ unique: true, fields: ["studioId", "slug"] }],
        },
    );
}
