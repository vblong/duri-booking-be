import { Op } from "sequelize";
import { User } from "../../../db/model_registry.js";
import { diManager, diManagerV2, getRoutes } from "../../../main.js";
import { DiToken, SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { uuid } from "../../../helper/uuid_helper.js";
import { EventTypes } from "../events/event-types.js";
import { defaultEmployeeRolePermissions } from "../studio-role/studio-permission.js";
import { Studio } from "./studio_model.js";
import { StudioRole } from "../studio-role/studio-role.model.js";
import { SUPPORT_ROLE_SLUG } from "../support-access/support-access.constants.js";
import type { SupportAccessService } from "../support-access/support-access.service.js";
import { ErrorEnum, newError } from "../errors/error.enum.js";
import { StudioCreateDTO } from "./StudioCreateDTO.js";
import {
  StudioEmployee,
  StudioEmployeeRole,
} from "./studio-employee/studio-employee.model.js";

export class StudioService {
  registerEventListeners() {
    const eventBusService = diManagerV2.get(DiToken.EVENT_BUS);

    eventBusService.on(EventTypes.Store.Created, (data: any) => {
      this.createStoreDefaultRoles(data);
    });
  }

  async getMyStudios(employeeId: string) {
    try {
      const studioEmployeeService = diManagerV2.get(DiToken.STUDIO_EMPLOYEE);
      const relationships = (
        await studioEmployeeService.getByEmployeeId(employeeId)
      ).map((e: any) => e.get({ plain: true }));

      // A support account only sees the studio while its grant is alive.
      const supportAccessService: SupportAccessService = diManagerV2.get(
        DiToken.SUPPORT_ACCESS,
      );
      const activeSupportStudioIds = new Set(
        await supportAccessService.activeStudioIdsForUser(employeeId),
      );
      const supportRoleIds = new Set(
        (
          (await StudioRole.findAll({
            where: { slug: SUPPORT_ROLE_SLUG },
            attributes: ["id"],
            raw: true,
          })) as { id: string }[]
        ).map((role) => role.id),
      );
      const visibleRelationships = relationships.filter(
        (relationship: any) =>
          !supportRoleIds.has(relationship.studioRoleId) ||
          activeSupportStudioIds.has(relationship.studioId),
      );

      const workAtStudioIds = visibleRelationships.map(
        (e: any) => e.studioId,
      );
      let studios = (
        await Studio.findAll({
          where: {
            id: {
              [Op.in]: workAtStudioIds,
            },
          },
        })
      ).map((e) => e.get({ plain: true }));
      studios = studios.map((e) => ({
        ...e,
        relationship:
          visibleRelationships.find((f: any) => f.studioId === e.id) ?? {},
      }));
      return studios;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getById(id: string) {
    try {
      const studio = await Studio.findByPk(id);
      return studio;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByHandle(handle: string) {
    try {
      const studio = await Studio.findOne({
        where: { handle },
      });
      return studio;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByIdHandle(input: string) {
    try {
      let studio = await Studio.findOne({ where: { id: input } });
      if (studio) return studio;
      studio = await Studio.findOne({ where: { handle: input } });
      if (studio) return studio;
      throw newError(ErrorEnum.NotFound);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  isHandleAllow(input: string) {
    try {
      const allRoutes = getRoutes();
      const reservedWords = new Set();

      allRoutes.forEach((route) => {
        const firstSegment = route.path.split("/")[1];
        if (firstSegment) reservedWords.add(firstSegment);
      });
      return reservedWords.has(input);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async create(actor: { id: string }, input: StudioCreateDTO) {
    try {
      // Check the subscription plan
      const suService = diManagerV2.get(SERVICE_TOKEN.SUBSCRIPTION_USER);
      const canCreate = await suService.canCreateStudio(actor?.id);
      if (!canCreate) throw new Error("Lack subscription plan");
      let {
        name,
        description,
        street,
        streetNumber,
        postalCode,
        city,
        email,
        phone,
        image,
        slug,
      } = input;

      // Check handle/slug
      if (slug) {
        const slugExisted = await Studio.findOne({ where: { handle: slug } });
        if (slugExisted) throw new Error("Slug existed");
      } else {
        slug = this.generateSlug(name);
        let slugExisted = true;
        let count = 1;
        while (slugExisted) {
          const studioSlug = await Studio.findOne({ where: { handle: slug } });
          if (studioSlug) {
            slug = `${slug}-${count}`;
            count += 1;
          } else {
            slugExisted = false;
          }
        }
      }

      // Generate id
      let id = uuid();
      let idExisted = true;
      while (idExisted) {
        const studioExisted = await Studio.findByPk(id);
        if (studioExisted) id = uuid();
        else idExisted = false;
      }

      // Create the actual studio
      const studio = await Studio.create({
        id,
        name,
        description: description ?? "",
        street: street ?? "",
        streetNumber: streetNumber ?? "",
        postalCode: postalCode ?? "",
        city: city ?? "",
        email: email ?? "",
        phone: phone ?? "",
        image,
        handle: slug,
        createdBy: actor.id,
      });

      // Create relationship of owner
      await StudioEmployee.create({
        employeeId: actor.id,
        studioId: id,
        alias: null,
        description: null,
        role: StudioEmployeeRole.OWNER,
      });

      // New booking type: normal, block and vacation
      const bookingTypeService = diManagerV2.get(DiToken.BOOKING_TYPE);
      await bookingTypeService.createInitialTypes(id);

      // allow anyOneBooking
      const studioSettingService = diManagerV2.get(
        SERVICE_TOKEN.STUDIO_SETTING,
      );
      await studioSettingService.createUpdate(
        actor.id,
        id,
        false,
        "allowAnyoneBooking",
        true,
      );

      const eventBusService = diManagerV2.get(SERVICE_TOKEN.EVENT_BUS);
      eventBusService.emit(EventTypes.Store.Created, studio);

      return studio;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  generateSlug(name: string) {
    return name
      .toLowerCase()
      .normalize("NFD") // split accents
      .replace(/[\u0300-\u036f]/g, "") // remove accents
      .trim()
      .replace(/\s+/g, "-") // spaces → dash
      .replace(/[^a-z0-9-]/g, "") // remove invalid chars
      .replace(/--+/g, "-") // collapse dashes
      .replace(/^-+/, "") // no leading dash
      .replace(/-+$/, ""); // no trailing dash
  }

  async getStudioOwner(studioId: string) {
    try {
      const studio = await this.getById(studioId);
      if (!studio) throw new Error("Can't extract studio info");
      const owner = await (User as any).findByPk(studio.createdBy);
      return owner;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async studioValid(studioId: string) {
    try {
      const owner = await this.getStudioOwner(studioId);
      if (!owner) throw new Error("Error extracting studio validity");
      const subscriptionUserService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER,
      );
      const valid = await subscriptionUserService.isCurrentPlanValid(owner.id);
      return valid;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async createStoreDefaultRoles(eventData: any) {
    try {
      const studioId = eventData?.id;

      const studioRoleService = diManagerV2.get(DiToken.STUDIO_ROLE);
      const role = await studioRoleService.createRole({
        studioId,
        name: "Employee",
        isDefault: true,
      });

      await studioRoleService.replacePermissions(
        role.id,
        defaultEmployeeRolePermissions(),
      );
    } catch (err: any) {
      throw new Error(err);
    }
  }
}
