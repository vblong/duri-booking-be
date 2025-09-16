import paypal from "@paypal/checkout-server-sdk";
import express from "express";
import {
  endpointBadRequest,
  endpointError,
} from "../../helper/endpoint_helper.js";

export const router = express.Router();

function environment(clientId, clientSecret) {
  clientId =
    "AZcb5zwOB_uTwjpY9_jpYPAdwwvreFMuFAC1heUbZFqzQRBp66B1-5-WeFhlKpkpnlkRfK0KRuqkHz49";
  clientSecret =
    "EAej3VU_F4KckN7xfC5IeYBxSoOUqa7YRgkVhInqT2XLg-wa08TfVr-6o1BCJFT43pnwxf1X-064JhLS";
  return new paypal.core.SandboxEnvironment(clientId, clientSecret);
}

export function client() {
  return new paypal.core.PayPalHttpClient(environment());
}

// Create order
router.post("/paypal/create-order", async (req, res) => {
  try {
    const { value } = req.body;

    if (!value) return endpointBadRequest(res, "Value required");

    const createdAt = new Date();
    const paypalClient = client();
    const paypalRequest = new paypal.orders.OrdersCreateRequest();
    paypalRequest.prefer("return=representation");
    paypalRequest.requestBody({
      intent: "CAPTURE",
      purchase_units: [
        {
          amount: {
            currency_code: "EUR",
            value: value.toString(), // e.g. "10.00"
          },
        },
      ],
    });
    const order = await paypalClient.execute(paypalRequest);
    return res.json({ id: order.result.id });
  } catch (err) {
    return endpointError(res, err);
  }
});

router.post("/paypal/capture-order", async (req, res) => {
  try {
    const { orderID } = req.body;
    if (!orderID) {
      return res.status(400).json({ error: "Order ID is required" });
    }

    const paypalClient = client();
    const paypalRequest = new paypal.orders.OrdersCaptureRequest(orderID);
    paypalRequest.requestBody({});

    const capture = await paypalClient.execute(paypalRequest);

    const status = capture.result.status;
    // const userId = req.user.id;
    // Find the corresponding purchase record
    // const [purchases] = await pool.execute(
    //   "SELECT * FROM purchase WHERE userId = ? AND status = ? ORDER BY createdAt DESC LIMIT 1",
    //   [userId, "open"]
    // );
    // if (purchases.length === 0) {
    //   return res
    //     .status(404)
    //     .json({ error: "No open purchase found for the user" });
    // }

    // const purchase = purchases[0];
    return res.json(capture.result);
    // if (status === "COMPLETED") {
    //   // Update purchase status
    //   await pool.execute(
    //     "UPDATE purchase SET status = ?, metadata = ? WHERE id = ?",
    //     ["completed", orderID, purchase.id]
    //   );

    //   // Update user's tokens
    //   const receivedTokens = {};
    //   PRICE_LIST.forEach((bundle) => {
    //     receivedTokens[bundle.price] = bundle.tokens;
    //   });

    //   await pool.execute(
    //     "UPDATE users SET available_coins = available_coins + ? WHERE id = ?",
    //     [receivedTokens[purchase.amount], userId]
    //   );

    //   res.json(capture.result);
    // } else {
    //   // Update purchase status to reflect failure
    //   await pool.execute("UPDATE purchase SET status = ? WHERE id = ?", [
    //     status.toLowerCase(),
    //     purchase.id,
    //   ]);

    //   res.status(400).json({ error: "Order not successful" });
    // }
  } catch (err) {
    console.log("error is", err);
    res.status(500).send(err.message);
  }
});
