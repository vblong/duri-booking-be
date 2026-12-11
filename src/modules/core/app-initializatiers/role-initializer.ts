import { Constants } from "../../../../consts.js";
import { Role } from "../../role/role.model.js";

const defaultRoles = [
    { name: "Admin", level: Constants.ROLE_ADMIN_LEVEL },
    { name: "Manager", level: Constants.ROLE_MANAGER_LEVEL },
    { name: "Customer", level: Constants.ROLE_CUSTOMER_LEVEL },
    { name: "Observer", level: Constants.ROLE_OBSERVER_LEVEL },
    { name: "Moderator", level: Constants.ROLE_MODERATOR_LEVEL },
];
export async function initRoles() {
    try {
        // Create the basic roles for authentication purposes: admin | manager | observer | customer | moderator
        for (const r of defaultRoles) {
            const dbRole = await Role.findOne({
                where: {
                    name: r.name,
                    level: r.level,
                },
                raw: true,
            });
            if (!dbRole) {
                await Role.create({
                    name: r.name,
                    default: r.name === "Customer",
                    isSystem: true,
                    slug: r.name.toLowerCase(),
                    level: r.level,
                });
            }
        }
        return;
    } catch (err: any) {
        throw new Error(err);
    }
}
