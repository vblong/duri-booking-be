import { Studio } from "../../db/model_registry.js";

export async function canAccountEditStudio(accountId, studioId) {
  try {
    console.log("hehe", accountId, studioId);
    const studio = await Studio.findByPk(studioId);
    if (!studio) return Promise.resolve(false);
    return Promise.resolve(studio.createdBy === accountId);
  } catch (error) {
    return Promise.reject(new Error(error));
  }
}
