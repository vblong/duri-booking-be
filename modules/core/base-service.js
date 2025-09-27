import { models } from "../../db/model_registry.js";

export class BaseService {
  _modelName;

  constructor(modelName) {
    let errorMessage = "";
    if (typeof modelName !== "string" || modelName.length === 0) {
      errorMessage = `Model name is ${modelName}`;
    }
    if (!models[modelName]) {
      errorMessage = `${modelName} is not registered with global models manager`;
    }

    if (errorMessage?.length) {
      throw new Error(`Error registering service. ${errorMessage}`);
    }
    this._modelName = modelName;
  }

  getModel() {
    return models[this._modelName];
  }
}
