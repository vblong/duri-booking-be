import { diManager, diManagerV2 } from "../../../../main.js";
import {
    DiToken,
    SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { Customer } from "../customer/customer.model.js";
import { CustomerTagMap } from "./customer-tag-map.model.js";
import { CustomerTag } from "./customer-tag.model.js";
import { CustomerTagService } from "./customer-tag.service.js";

export class CustomerTagMapService {
    async addTagController(actorId: string, customerId: number, tagId: number) {
        try {
            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const tag = await CustomerTag.findByPk(tagId);
            if (!tag) throw newError(ErrorEnum.NotFound);

            const studioId = tag?.storeId;
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                studioId,
            );
            if (!canManage) throw newError(ErrorEnum.Prohibited);
            return this.addTag(customerId, tagId);
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async removeTagController(
        actorId: string,
        customerId: number,
        tagId: number,
    ) {
        try {
            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const tag = await CustomerTag.findByPk(tagId);
            if (!tag) throw newError(ErrorEnum.NotFound);

            const studioId = tag?.storeId;
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                studioId,
            );
            if (!canManage) throw newError(ErrorEnum.Prohibited);
            return this.removeTag(customerId, tagId);
        } catch (err: any) {
            throw new Error(err);
        }
    }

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

    async customerHasTag(
        customerId: number,
        storeId: string,
        name: string,
        tagType: string,
    ) {
        try {
            const customerTagService: CustomerTagService = diManagerV2.get(
                DiToken.CUSTOMER_TAG,
            );
            const customerTag = await customerTagService.getTag(
                storeId,
                name,
                tagType,
            );
            if (!customerTag) return false;

            const customerTagMap = await CustomerTagMap.findOne({
                where: {
                    customerId,
                    tagId: customerTag.id,
                },
            });
            return !!customerTagMap;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
