import { Op, UniqueConstraintError } from "sequelize";
import { User } from "../../../db/model_registry.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { AvailableLanguages, LANGUAGE } from "../../enums/language.enum.js";
import { EventBusService } from "../events/event-bus.service.js";
import { EventTypes } from "../events/event-types.js";
import { t } from "../translation/translate.service.js";
import {
    StudioPermission,
    StudioPermissionKey,
    defaultEmployeeRolePermissions,
} from "./studio-permission.js";
import { StudioRolePermission } from "./studio-role-permission.model.js";
import { StudioRole } from "./studio-role.model.js";
import { StudioEmployee } from "../studio/studio-employee/studio-employee.model.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { Studio } from "../studio/studio_model.js";

function generateSlug(value: string): string {
    const slug = value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

    if (!slug) {
        throw new Error("Role name must contain letters or numbers");
    }

    return slug;
}

async function generateUniqueSlug(
    studioId: string,
    value: string,
    excludedRoleId?: string,
): Promise<string> {
    const baseSlug = generateSlug(value);
    let slug = baseSlug;
    let suffix = 1;

    while (
        await StudioRole.findOne({
            where: {
                studioId,
                slug,
                ...(excludedRoleId ? { id: { [Op.ne]: excludedRoleId } } : {}),
            },
            attributes: ["id"],
        })
    ) {
        slug = `${baseSlug}-${suffix}`;
        suffix += 1;
    }

    return slug;
}

export class StudioRoleService {
    registerEventListeners() {
        const eventBusService: EventBusService = diManagerV2.get(DiToken.EVENT_BUS);
        eventBusService.on(EventTypes.Employee.Added, (data) =>
            this.onEmployeeAdded(data),
        );
    }

    async hasPermission(
        employeeId: string,
        studioId: string,
        permissionKey: StudioPermissionKey | string,
        requestRelationshipId: string | null = null,
    ): Promise<boolean> {
        // The studio creator has full permissions
        // the employeeId is the account that created the studioId === root account
        const studio = await Studio.findByPk(studioId, {
            raw: true,
        });
        if (!studio) throw newError(ErrorEnum.NotFound);

        // Salon creator (root account of the studio) has access
        if (studio.createdBy === employeeId) return true;

        const relationship = await StudioEmployee.findOne({
            where: { employeeId, studioId },
            attributes: ["id", "role", "studioRoleId", "employeeId"],
            raw: true,
        });

        if (!relationship) return false;

        // Member who requests their own data has access
        if (relationship.id === requestRelationshipId) return true;

        if (relationship.studioRoleId) {
            const permission = await (StudioRolePermission as any).findOne({
                where: {
                    studioRoleId: relationship.studioRoleId,
                    permissionKey,
                    granted: true,
                },
                raw: true,
            });
            return Boolean(permission);
        }

        // fall back to legacy logic
        // todo deprecate it
        return (
            permissionKey === "studio.manage" &&
            ["owner", "manager"].includes(relationship.role)
        );
    }

    async getByStudioId(studioId: string) {
        return StudioRole.findAll({
            where: { studioId },
            include: [{ model: StudioRolePermission }],
            order: [["name", "ASC"]],
        });
    }

    async getUserRoleInStudio(employeeId: string, studioId: string) {
        const studio = await Studio.findByPk(studioId, {
            attributes: ["id"],
            raw: true,
        });
        if (!studio) return null;

        const relationship = await StudioEmployee.findOne({
            where: { employeeId, studioId },
            attributes: ["role", "studioRoleId"],
            raw: true,
        });

        if (!relationship) return null;

        return relationship.studioRoleId
            ? await this.getById(relationship.studioRoleId)
            : null;
    }

    async getById(roleId: string) {
        return StudioRole.findByPk(roleId, {
            include: [{ model: StudioRolePermission }],
        });
    }

    private async persistRoleCreation(
        input: {
            studioId: string;
            name: string;
            description?: string;
            isDefault?: boolean;
            createdBy?: string;
        },
        slug: string,
    ) {
        const roleData = {
            ...input,
            slug,
            isDefault: input.isDefault ?? false,
        };

        if (input.isDefault !== true) {
            return StudioRole.create(roleData);
        }

        return StudioRole.sequelize!.transaction(async (transaction) => {
            await StudioRole.update(
                { isDefault: false },
                { where: { studioId: input.studioId }, transaction },
            );
            return StudioRole.create(roleData, { transaction });
        });
    }

    async createRole(input: {
        studioId: string;
        name: string;
        description?: string;
        isDefault?: boolean;
        createdBy?: string;
    }) {
        for (let attempt = 0; attempt < 5; attempt += 1) {
            const slug = await generateUniqueSlug(input.studioId, input.name);

            try {
                return await this.persistRoleCreation(input, slug);
            } catch (error) {
                if (!(error instanceof UniqueConstraintError) || attempt === 4) {
                    throw error;
                }
            }
        }

        throw new Error("Unable to generate a unique role slug");
    }

    private async persistRoleUpdate(
        role: StudioRole,
        roleId: string,
        updates: { description?: string | null; isDefault?: boolean },
        name?: string,
    ) {
        const roleUpdates = {
            ...updates,
            ...(name !== undefined ? { name } : {}),
        };

        if (updates.isDefault !== true) {
            await role.update(roleUpdates);
            return;
        }

        await StudioRole.sequelize!.transaction(async (transaction) => {
            await StudioRole.update(
                { isDefault: false },
                {
                    where: {
                        studioId: role.studioId,
                        id: { [Op.ne]: roleId },
                    },
                    transaction,
                },
            );
            await role.update(roleUpdates, { transaction });
        });
    }

    private async retryRoleUpdate(update: () => Promise<void>) {
        for (let attempt = 0; attempt < 5; attempt += 1) {
            try {
                await update();
                return;
            } catch (error) {
                if (!(error instanceof UniqueConstraintError) || attempt === 4) {
                    throw error;
                }
            }
        }

        throw new Error("Unable to generate a unique role slug");
    }

    async updateRole(
        roleId: string,
        input: {
            name?: string;
            description?: string | null;
            isDefault?: boolean;
        },
    ) {
        const role = await StudioRole.findByPk(roleId);
        if (!role) return null;

        const updates = {
            ...(input.description !== undefined
                ? { description: input.description }
                : {}),
            ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
        };

        const persistUpdate = () =>
            this.persistRoleUpdate(role, roleId, updates, input.name);

        if (input.name === undefined) {
            await persistUpdate();
        } else {
            await this.retryRoleUpdate(persistUpdate);
        }

        return role;
    }

    async replacePermissions(studioRoleId: string, permissionKeys: string[]) {
        if (!Array.isArray(permissionKeys)) {
            throw new Error("permissionKeys must be an array");
        }

        const role = await StudioRole.findByPk(studioRoleId);
        if (!role) return null;

        const uniquePermissionKeys = [...new Set(permissionKeys)];

        await StudioRole.sequelize!.transaction(async (transaction) => {
            await StudioRolePermission.destroy({
                where: { studioRoleId },
                transaction,
            });

            if (uniquePermissionKeys.length) {
                await StudioRolePermission.bulkCreate(
                    uniquePermissionKeys.map((permissionKey) => ({
                        studioRoleId,
                        permissionKey,
                        granted: true,
                    })),
                    { transaction },
                );
            }
        });

        return this.getById(studioRoleId);
    }

    async deleteRole(roleId: string) {
        const role = await StudioRole.findByPk(roleId);
        if (!role) return false;

        await StudioRole.sequelize!.transaction(async (transaction) => {
            await StudioEmployee.update(
                { studioRoleId: null },
                { where: { studioRoleId: roleId }, transaction },
            );
            await StudioRolePermission.destroy({
                where: { studioRoleId: roleId },
                transaction,
            });
            await role.destroy({ transaction });
        });

        return true;
    }

    async onEmployeeAdded(eventData: any) {
        try {
            const { studioId, employeeId } = eventData;

            const defaultRole = await this.getDefaultRole(studioId);
            if (!defaultRole) return;

            const relationship = await StudioEmployee.findOne({
                where: {
                    studioId,
                    employeeId,
                },
            });

            if (!relationship) throw newError(ErrorEnum.NotFound);

            relationship.studioRoleId = defaultRole.id;
            await relationship.save();
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async getDefaultRole(storeId: string) {
        return await StudioRole.findOne({
            where: {
                studioId: storeId,
                isDefault: true,
            },
        });
    }

    async resetAllStudiosRolesPermissions() {
        try {
            const studios: any[] = await Studio.findAll({
                attributes: ["id", "createdBy"],
                raw: true,
            });
            const creatorIds = [
                ...new Set(studios.map((s) => s.createdBy).filter(Boolean)),
            ];
            const creators: any[] = creatorIds.length
                ? await (User as any).findAll({
                    where: { id: creatorIds },
                    attributes: ["id", "language"],
                    raw: true,
                })
                : [];
            const languageByUserId = new Map(creators.map((u) => [u.id, u.language]));
            const permissionKeys = [...new Set(defaultEmployeeRolePermissions())];

            for (const studio of studios) {
                const language = languageByUserId.get(studio.createdBy);
                // Languages without a translation file fall back to English
                const name = t(
                    AvailableLanguages.includes(language) ? language : LANGUAGE.ENGLISH,
                    "studioRole.employee",
                );

                await StudioRole.sequelize!.transaction(async (transaction) => {
                    const existingRoleIds = (
                        await StudioRole.findAll({
                            where: { studioId: studio.id },
                            attributes: ["id"],
                            transaction,
                        })
                    ).map((r) => r.id);

                    // Delete all existing roles of the studio before recreating the default one
                    if (existingRoleIds.length) {
                        await StudioEmployee.update(
                            { studioRoleId: null },
                            {
                                where: { studioRoleId: existingRoleIds },
                                transaction,
                            },
                        );
                        await StudioRolePermission.destroy({
                            where: { studioRoleId: existingRoleIds },
                            transaction,
                        });
                        await StudioRole.destroy({
                            where: { id: existingRoleIds },
                            transaction,
                        });
                    }

                    const role = await StudioRole.create(
                        {
                            studioId: studio.id,
                            name,
                            slug: generateSlug(name),
                            isDefault: true,
                        },
                        { transaction },
                    );

                    await StudioRolePermission.bulkCreate(
                        permissionKeys.map((permissionKey) => ({
                            studioRoleId: role.id,
                            permissionKey,
                            granted: true,
                        })),
                        { transaction },
                    );

                    await StudioEmployee.update(
                        { studioRoleId: role.id },
                        { where: { studioId: studio.id }, transaction },
                    );
                });
            }
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
