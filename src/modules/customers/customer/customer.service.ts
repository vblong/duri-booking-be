import { normalizePhone } from "../../../../helper/phone_helper.js";
import { diManager } from "../../../../main.js";
import { SERVICE_TOKEN } from "../../../../modules/core/service-token.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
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

            let cus = await Customer.findOne({ where: { phone } });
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

            if (input.birthday) customer.birthday = input.birthday;
            if (input.gender) customer.gender = input.gender;
            if (input.email && customer.email !== input.email) {
                customer.email = input.email;
                customer.emailVerified = true;
            }
            if (input.name && customer.name !== input.name) {
                customer.name = input.name;
                customer.nameVerified = true;
            }
            if (input.phone) {
                const normalizedInputPhone = normalizePhone(input.phone);
                if (normalizedInputPhone && normalizedInputPhone !== customer.phone) {
                    const customerWithPhone = await Customer.findOne({
                        where: {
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
            if (input.note && input.note !== customer.note)
                customer.note = input.note;

            await customer.save();
            return customer;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
