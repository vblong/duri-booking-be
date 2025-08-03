import { Op } from "sequelize";
import { Service, ServiceExtra } from "../../db/model_registry.js";
import {
  isPositiveNumberError,
  isStringError,
} from "../../helper/endpoint_validator.js";
import { deleteFile } from "../../helper/fileUpload.js";
import { isServiceGroupExisted } from "../service-group/service-groups_service.js";
import { deleteServiceExtra } from "../service-extra/service_extra.service.js";

export async function getServiceById(id) {
  try {
    const service = await Service.findByPk(id);
    return Promise.resolve(service);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getServiceListByIds(ids) {
  try {
    const entries = await Service.findAll({
      where: {
        id: {
          [Op.in]: ids,
        },
      },
    });
    return Promise.resolve(entries);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function createService(input) {
  try {
    const {
      name,
      description,
      price,
      durationInMinutes,
      createdBy,
      serviceGroupId,
    } = input;
    let error;
    error =
      isStringError(name, "name") ||
      isPositiveNumberError(price, "price") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes") ||
      isStringError(createdBy, "createdBy") ||
      isStringError(serviceGroupId, "serviceGroupId");
    if (error) return Promise.reject(error);

    if (!(await isServiceGroupExisted(serviceGroupId)))
      return Promise.reject(new Error("Can't find service group"));

    // Get the count of existing services in the specific serviceGroupId
    const existingServices = await Service.count({
      where: {
        serviceGroupId: serviceGroupId,
      },
    });
    const sortOrder = existingServices;

    const newService = await Service.create({
      ...input,
      sortOrder,
    });
    return Promise.resolve(newService);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function updateService(input) {
  try {
    const { id, name, description, price, durationInMinutes, sortOrder } =
      input;
    const error =
      isStringError(id, "id") ||
      isStringError(name, "name") ||
      isPositiveNumberError(sortOrder, "sortOrder") ||
      isPositiveNumberError(price, "price") ||
      isPositiveNumberError(durationInMinutes, "durationInMinutes");

    if (error) return Promise.reject(error);

    const service = await Service.findByPk(id);
    if (!service) return Promise.reject(new Error("Can't find service"));

    await service.update(input);
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function changeServiceImage(id, filename) {
  try {
    const service = await Service.findByPk(id);
    if (!service) return Promise.resolve(false);

    const oldFilename = service.image;
    if (oldFilename) deleteFile(oldFilename);

    service.image = filename;
    await service.save();

    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function deleteService(id) {
  try {
    const service = await Service.findByPk(id);
    if (!service) return Promise.reject(new Error("Can't find service"));

    // Delete its service extras
    const serviceExtras = await ServiceExtra.findAll({
      where: {
        serviceId: id,
      },
    });
    await Promise.all(
      serviceExtras.map((se) => {
        const xtraId = se.id;
        return deleteServiceExtra(xtraId);
      })
    );

    if (service?.image?.length) deleteFile(service.image);
    await service.destroy();
    return Promise.resolve(true);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function isServiceExisted(id) {
  try {
    const service = await Service.findByPk(id);
    return Promise.resolve(service ? true : false);
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}

export async function getServicesTotalPriceAndDuration(serviceIds) {
  try {
    const entries = await Service.findAll({
      where: {
        id: {
          [Op.in]: serviceIds,
        },
      },
    });
    let totalPrice = entries.reduce((acc, curr) => acc + curr.price, 0);
    let totalDuration = entries.reduce(
      (acc, curr) => acc + curr.durationInMinutes,
      0
    );
    return Promise.resolve({ totalPrice, totalDuration });
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
