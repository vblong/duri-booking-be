import express from "express";
import {
    authenticateToken,
    authorizeRoles,
} from "../../../helper/authentication.js";
import {
    endpointBadRequest,
    endpointBoolean,
    endpointError,
} from "../../../helper/endpoint_helper.js";
import { normalizeImage, upload } from "../../../helper/fileUpload.js";
import { StudioEmployeeImageService } from "./studio-employee-image.service.js";
import { diManagerV2 } from "../../../main.js";
import { DiToken } from "../../../modules/core/service-token.js";
import { StudioEmployeeImage } from "./studio-employee-image.model.js";
import { authorizeStudioPermission } from "../middlewares/endpoint-authorization.js";
import { StudioPermission } from "../studio-role/studio-permission.js";

export const studioEmployeeImageRoutes = express.Router();

// get by employeeid
// Public endpoint for customer to view studio
studioEmployeeImageRoutes.get(
    `/studio/:studioId/employee/:studioEmployeeId/images`,
    async (req, res) => {
        try {
            const { studioId, studioEmployeeId } = req.params;
            const entries = await StudioEmployeeImage.findAll({
                where: {
                    storeId: studioId,
                    studioEmployeeId,
                },
                raw: true,
            });
            return res.json(entries);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// upload (admin, manager)
studioEmployeeImageRoutes.post(
    `/studio/:studioId/employee/:studioEmployeeId/images`,
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.EMPLOYEE_PICTURE_MANAGE]),
    upload.single("image"),
    normalizeImage,
    async (req: any, res) => {
        try {
            const { studioId, studioEmployeeId } = req.params;
            if (!req?.file?.filename)
                return endpointBadRequest(res, "Common.Error.FileNotProvided");
            const studioEmployeeImageService: StudioEmployeeImageService =
                diManagerV2.get(DiToken.StudioEmployeeImage);
            const entry = await studioEmployeeImageService.create(
                studioEmployeeId,
                req.file.filename,
                studioId,
                req.user.id,
            );
            return res.json(entry);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);

// delete (admin, manager),
studioEmployeeImageRoutes.delete(
    `/studio/:studioId/employee/:studioEmployeeId/images/:imageId`,
    authenticateToken,
    authorizeRoles(["admin", "manager"]),
    authorizeStudioPermission([StudioPermission.EMPLOYEE_PICTURE_MANAGE]),
    async (req: any, res) => {
        try {
            const studioEmployeeImageService: StudioEmployeeImageService =
                diManagerV2.get(DiToken.StudioEmployeeImage);
            const result = await studioEmployeeImageService.delete(
                req.params.imageId,
            );
            return endpointBoolean(res, result);
        } catch (err: any) {
            return endpointError(res, err);
        }
    },
);
