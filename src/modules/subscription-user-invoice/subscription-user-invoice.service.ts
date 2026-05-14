import { SubscriptionUserInvoice } from "./subscription-user-invoice.model.js";

export class SubscriptionUserInvoiceService {
    async onInvoicePaid(stripeEvent: any) {
        try {
            await SubscriptionUserInvoice.create({
                userId: stripeEvent?.parent?.subscription_details?.metadata?.user_id,
                stripe_invoice_id: stripeEvent?.id,
                stripe_subscription_id:
                    stripeEvent?.parent?.subscription_details?.subscription,
                invoice_number: stripeEvent?.number,
                status: stripeEvent?.status,
                currency: stripeEvent?.lines?.data?.[0]?.currency,
                amount_paid: stripeEvent?.lines?.data?.[0]?.amount,
                hosted_invoice_url: stripeEvent?.hosted_invoice_url,
                invoice_pdf_url: stripeEvent?.invoice_pdf,
                period_start: stripeEvent?.period_start,
                period_end: stripeEvent?.period_end,
            });
            // toto create a history
            return;
        } catch (err: any) {
            throw new Error(err);
        }
    }
}
