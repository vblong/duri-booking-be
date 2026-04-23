import { isStringError } from "../../../../helper/endpoint_validator.js";
import { normalizePhone } from "../../../../helper/phone_helper.js";
import { diManager, diManagerV2 } from "../../../../main.js";
import {
    DiToken,
    SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { Gender } from "../../../enums/gender.enum.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { CustomerProfileService } from "../customer-profile/customer-profile.service.js";
import { Customer } from "./customer.model.js";

export class CustomerService {
    async createByBooking(
        phone: string,
        storeId: string,
        email: string,
        name: string,
        userId: string | null,
    ) {
        try {
            const correctPhone = normalizePhone(phone);
            if (correctPhone) phone = correctPhone;

            let cus = await Customer.findOne({ where: { storeId, phone } });
            if (cus) return cus;

            let customerCreationObject: any = { phone, storeId, email, name };
            if (userId)
                customerCreationObject = { ...customerCreationObject, userId };
            cus = await Customer.create(customerCreationObject);

            return cus;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async create(actorId: string, input: Partial<Customer>) {
        try {
            const error =
                isStringError(input?.name, "name") ||
                isStringError(input?.phone, "phone") ||
                isStringError(input?.storeId, "storeId");
            if (error) throw error;
            if (!input?.name || !input?.phone || !input?.storeId) return;
            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                input.storeId,
            );
            if (!canManage) throw newError(ErrorEnum.Prohibited);

            const correctPhone = normalizePhone(input.phone ?? "");

            const existedByPhone = await Customer.findOne({
                where: { phone: correctPhone ?? input.phone, storeId: input.storeId },
            });
            if (existedByPhone) throw new Error("Phone number existed");

            if (input.email) {
                const existedByEmail = await Customer.findOne({
                    where: { email: input.email, storeId: input.storeId },
                });
                if (existedByEmail) throw new Error("Email existed");
            }

            let query: any = {
                storeId: input.storeId,
                name: input?.name ?? "",
                phone: correctPhone ?? input.phone,
                email: input?.email ?? "",
                gender: input?.gender ?? Gender.OTHER,
                emailVerified: (input?.email?.length ?? 0) > 0,
                nameVerified: (input?.name?.length ?? 0) > 0,
                note: input?.note ?? "",
            };
            if (input?.birthday) query.birthday = input.birthday;
            const newCustomer = await Customer.create(query);

            const customerProfileService: CustomerProfileService = diManagerV2.get(
                DiToken.CUSTOMER_PROFILE,
            );
            await customerProfileService.createFromNewCustomer(newCustomer);
            return newCustomer;
        } catch (err: any) {
            throw new Error(err);
        }
    }

    async update(actorId: string, input: Partial<Customer>) {
        try {
            const customer = await Customer.findByPk(input?.id);
            if (!customer) throw newError(ErrorEnum.NotFound);

            const studioEmployeeService = diManager.get(
                SERVICE_TOKEN.STUDIO_EMPLOYEE,
            );
            const canManage = await studioEmployeeService.canManageStudio(
                actorId,
                customer.storeId,
            );
            if (!canManage) throw newError(ErrorEnum.Prohibited);

            customer.birthday = input?.birthday ?? customer.birthday;
            customer.gender = input?.gender ?? customer.gender;
            customer.note = input?.note ?? customer.note;

            if (input.name && customer.name !== input.name) {
                customer.name = input.name;
                customer.nameVerified = true;
            }
            if (input.email && customer.email !== input.email) {
                const customerWithEmail = await Customer.findOne({
                    where: {
                        storeId: customer.storeId,
                        email: input.email,
                    },
                    raw: true,
                });
                if (customerWithEmail)
                    throw new Error("A customer with this email is already existed");
                customer.email = input.email;
                customer.emailVerified = true;
            }
            if (input.phone) {
                const normalizedInputPhone = normalizePhone(input.phone);
                if (normalizedInputPhone && normalizedInputPhone !== customer.phone) {
                    const customerWithPhone = await Customer.findOne({
                        where: {
                            storeId: customer.storeId,
                            phone: normalizedInputPhone,
                        },
                        raw: true,
                    });
                    if (customerWithPhone) {
                        throw new Error("A customer with this phone is already existed");
                    }
                    customer.phone = normalizedInputPhone;
                } else {
                    customer.phone = input.phone;
                }
            }

            await customer.save();
            return customer;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
