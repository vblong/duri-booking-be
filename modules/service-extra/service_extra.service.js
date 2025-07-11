import { Op } from "sequelize";
import { ServiceExtra } from "../../db/model_registry.js";

export async function getServiceExtraListByIds(ids) {
  try {
    const entries = await ServiceExtra.findAll({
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

export async function getServiceExtrasTotalPriceAndDuration(serviceExtraIds) {
  try {
    const entries = await ServiceExtra.findAll({
      where: {
        id: {
          [Op.in]: serviceExtraIds,
        },
      },
    });
    const totalPrice = entries.reduce((acc, curr) => acc + curr.price, 0);
    const totalDuration = entries.reduce(
      (acc, curr) => acc + curr.durationInMinutes,
      0
    );
    return Promise.resolve({ totalPrice, totalDuration });
  } catch (err) {
    return Promise.reject(new Error(err));
  }
}
