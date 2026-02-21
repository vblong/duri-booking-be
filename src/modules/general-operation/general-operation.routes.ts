import express from "express";
import {
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { MailSenderService } from "../../../modules/mail-sender/mail-sender.service.js";
import { diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";

export const router = express.Router();

router.post("/general/contact", async (req, res) => {
  try {
    const { name, contact, message } = req.body;
    const mailService: MailSenderService = diManagerV2.get(
      SERVICE_TOKEN.MAIL_SENDER,
    );
    mailService.sendContactEmail(name, contact, message);
    return endpointSuccess(res);
  } catch (err: any) {
    return endpointError(res, err);
  }
});
