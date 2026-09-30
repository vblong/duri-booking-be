import { Op } from "sequelize";
import { Studio, StudioEmployee, User } from "../../db/model_registry.js";
import { diManager, diManagerV2, getRoutes } from "../../main.js";
import { BaseService } from "../core/base-service.js";
import { DiToken, SERVICE_TOKEN } from "../core/service-token.js";
import { uuid } from "../../helper/uuid_helper.js";
import { EventTypes } from "../../src/modules/events/event-types.js";
import { defaultEmployeeRolePermissions } from "../../src/modules/studio-role/studio-permission.js";

export class StudioService extends BaseService {
  registerEventListeners() {
    const eventBusService = diManagerV2.get(DiToken.EVENT_BUS);

    eventBusService.on(EventTypes.Store.Created, (data) => {
      this.createStoreDefaultRoles(data);
    });
  }

  async getMyStudios(employeeId) {
    try {
      const studioEmployeeService = diManager.get(
        SERVICE_TOKEN.STUDIO_EMPLOYEE,
      );
      const relationships = (
        await studioEmployeeService.getByEmployeeId(employeeId)
      ).map((e) => e.get({ plain: true }));
      const workAtStudioIds = relationships.map((e) => e.studioId);
      const model = this.getModel();
      let studios = (
        await model.findAll({
          where: {
            id: {
              [Op.in]: workAtStudioIds,
            },
          },
        })
      ).map((e) => e.get({ plain: true }));
      studios = studios.map((e) => ({
        ...e,
        relationship: relationships.find((f) => f.studioId === e.id) ?? {},
      }));
      return studios;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getById(id) {
    try {
      const model = this.getModel();
      const studio = await model.findByPk(id);
      return studio;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByHandle(handle) {
    try {
      const model = this.getModel();
      const studio = await model.findOne({
        where: { handle },
      });
      return studio;
    } catch (err) {
      throw new Error(err);
    }
  }

  async getByIdHandle(input) {
    try {
      const model = this.getModel();
      let studio = await model.findOne({ where: { id: input } });
      if (studio) return studio;
      studio = await model.findOne({ where: { handle: input } });
      if (studio) return studio;
      throw new Error("Not found");
    } catch (err) {
      throw new Error(err);
    }
  }

  async isHandleAllow(input) {
    try {
      const allRoutes = getRoutes();
      const reservedWords = new Set();

      allRoutes.forEach((route) => {
        const firstSegment = route.path.split("/")[1];
        if (firstSegment) reservedWords.add(firstSegment);
      });
      return reservedWords.has(input);
    } catch (err) {
      throw new Error(err);
    }
  }

  async create(actor, input) {
    try {
      // Check the subscription plan
      const suService = diManagerV2.get(SERVICE_TOKEN.SUBSCRIPTION_USER);
      const model = this.getModel();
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
        const slugExisted = await model.findOne({ where: { handle: slug } });
        if (slugExisted) throw new Error("Slug existed");
      } else {
        slug = this.generateSlug(name);
        let slugExisted = true;
        let count = 1;
        while (slugExisted) {
          const studioSlug = await model.findOne({ where: { handle: slug } });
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
        const studioExisted = await model.findByPk(id);
        if (studioExisted) id = uuid();
        else idExisted = false;
      }

      // Create the actual studio
      const studio = await model.create({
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
        role: "owner",
      });

      // New booking type: normal, block and vacation
      const bookingTypeService = diManager.get(SERVICE_TOKEN.BOOKING_TYPE);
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
    } catch (err) {
      throw new Error(err);
    }
  }

  generateSlug(name) {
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

  async getStudioOwner(studioId) {
    try {
      const studio = await this.getById(studioId);
      if (!studio) throw new Error("Can't extract studio info");
      const owner = await User.findByPk(studio.createdBy);
      return owner;
    } catch (err) {
      throw new Error(err);
    }
  }

  async studioValid(studioId) {
    try {
      const owner = await this.getStudioOwner(studioId);
      if (!owner) throw new Error("Error extracting studio validity");
      const subscriptionUserService = diManagerV2.get(
        SERVICE_TOKEN.SUBSCRIPTION_USER,
      );
      const valid = await subscriptionUserService.isCurrentPlanValid(owner.id);
      return valid;
    } catch (err) {
      throw new Error(err);
    }
  }

  async createStoreDefaultRoles(eventData) {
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
    } catch (err) {
      throw new Error(err);
    }
  }
}

export async function canAccountEditStudio(accountId, studioId) {
  try {
    const studio = await Studio.findByPk(studioId);
    if (!studio) return false;
    return studio.createdBy === accountId;
  } catch (error) {
    throw new Error(error);
  }
}
