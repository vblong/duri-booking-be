import { normalizePhone } from "../../../../helper/phone_helper.js";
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
}
