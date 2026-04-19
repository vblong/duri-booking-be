import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { Customer } from "../customer/customer.model.js";
import { CustomerTagMap } from "./customer-tag-map.model.js";
import { CustomerTag } from "./customer-tag.model.js";

export class CustomerTagMapService {
    async addTag(customerId: number, tagId: number) {
        try {
            const customer = await Customer.findByPk(customerId);
            const customerTag = await CustomerTag.findByPk(tagId);
            if (!customer || !customerTag) throw newError(ErrorEnum.NotFound);
            if (customer.storeId !== customerTag.storeId)
                throw newError(ErrorEnum.BadRequest);

            let tagMap = await CustomerTagMap.findOne({
                where: {
                    customerId,
                    tagId,
                },
            });
            if (tagMap) return tagMap;

            tagMap = await CustomerTagMap.create({
                customerId,
                tagId,
            });
            return tagMap;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async removeTag(customerId: number, tagId: number) {
        try {
            const customer = await Customer.findByPk(customerId);
            const customerTag = await CustomerTag.findByPk(tagId);
            if (!customer || !customerTag) throw newError(ErrorEnum.NotFound);
            if (customer.storeId !== customerTag.storeId)
                throw newError(ErrorEnum.BadRequest);

            let tagMap = await CustomerTagMap.findOne({
                where: {
                    customerId,
                    tagId,
                },
            });

            if (tagMap) await tagMap.destroy();

            return true;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
