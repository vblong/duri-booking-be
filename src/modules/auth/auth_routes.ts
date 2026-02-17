import bcrypt from "bcrypt";
import express from "express";
import jwt from "jsonwebtoken";
import { Constants } from "../../../consts.js";
import { pool } from "../../../db/db.js";
import {
  authenticateToken,
  authorizeRoles,
  SECRET_KEY,
} from "../../../helper/authentication.js";
import {
  endpointBadRequest,
  endpointError,
  endpointSuccess,
} from "../../../helper/endpoint_helper.js";
import { isStringError } from "../../../helper/endpoint_validator.js";
import { diManager, diManagerV2 } from "../../../main.js";
import { SERVICE_TOKEN } from "../../../modules/core/service-token.js";
import { MailSenderService } from "../../../modules/mail-sender/mail-sender.service.js";
import { Role } from "../role/role.model.js";
import { UserRoleService } from "../user-role/user-role.service.js";
import { TokenType } from "../user-token/user-token.model.js";
import { UserTokenService } from "../user-token/user-token.service.js";
import { randomBytes } from "crypto";
import { User } from "../../../db/model_registry.js";

export const router = express.Router();

// Helper functions
async function generateToken(user: any) {
  try {
    const userRoleService: UserRoleService = diManagerV2.get(
      SERVICE_TOKEN.USER_ROLE,
    );
    const roles = (await Role.findAll()).map((e) => e.get({ plain: true }));
    const userRoles = new Set(
      (await userRoleService.getByUserId(user.id)).map((e) => e.roleId),
    );
    const assignedRoles = roles
      .filter((e) => userRoles.has(e.id))
      .map((e) => ({
        name: e.name,
        id: e.id,
      }));
    return jwt.sign(
      { id: user.id, email: user.email, role: user.role, roles: assignedRoles },
      SECRET_KEY,
      {
        expiresIn: Constants.ACCESS_TOKEN_TTL,
      },
    );
  } catch (err: any) {
    throw new Error(err);
  }
}

router.post("/register", async (req, res) => {
  try {
    const AVAILABLE_ROLES = ["admin", "customer", "employee", "manager"];
    const { name, email, password, role } = req.body;
    const hashedPassword = password ? await bcrypt.hash(password, 10) : null;
    await pool.execute(
      "INSERT INTO user (id, name, email, password, role, createdAt, updatedAt) VALUES (UUID(), ?, ?, ?, ?, NOW(), NOW())",
      [
        name,
        email,
        hashedPassword,
        AVAILABLE_ROLES.includes(role) ? role : "customer",
      ],
    );

    const userServiceModel = diManager.get(SERVICE_TOKEN.USER).getModel();
    const user = await userServiceModel.findOne({ where: { email } });
    if (!user) throw new Error("Registering failed");

    // Assign initial role
    const userRoleService: UserRoleService = diManagerV2.get(
      SERVICE_TOKEN.USER_ROLE,
    );
    await userRoleService.assignInitialRole(user.id, "null");

    // Create email verification token
    const userTokenService: UserTokenService = diManagerV2.get(
      SERVICE_TOKEN.USER_TOKEN,
    );
    const emailVerificationToken = await userTokenService.create(
      user.id,
      TokenType.EMAIL_VERIFICATION,
      604800000, // 7 days
      "{}",
    );
    const emailVerificationUrl = `${
      process.env.CLIENT_URL
    }/verify-email?token=${encodeURIComponent(
      emailVerificationToken,
    )}&email=${encodeURIComponent(user.email)}`;

    const mailSenderService: MailSenderService = diManagerV2.get(
      SERVICE_TOKEN.MAIL_SENDER,
    );
    mailSenderService.sendEmailVerificationEmail(
      [user.email],
      emailVerificationUrl,
      name,
    );

    return res.json(user);
  } catch (error: any) {
    return endpointError(res, error);
  }
});

router.post("/user/email/verify", async (req, res) => {
  try {
    const { email, token } = req.body;
    const error: any =
      isStringError(email, "email") || isStringError(token, "token");
    if (error) return endpointError(res, error);

    const userService = diManager.get(SERVICE_TOKEN.USER);
    const userServiceModel = userService.getModel();
    const user = await userServiceModel.findOne({
      where: { email },
    });
    if (!user) return endpointBadRequest(res, "User not found");

    // verify can save
    const userTokenService = diManager.get(SERVICE_TOKEN.USER_TOKEN);
    const result = await userTokenService.verify(
      user.id,
      TokenType.EMAIL_VERIFICATION,
      token,
    );
    if (!result) return endpointBadRequest(res, "Link expired");
    await userService.verifyEmail(user.id);

    // Send email
    const mailSenderService: MailSenderService = diManagerV2.get(
      SERVICE_TOKEN.MAIL_SENDER,
    );
    mailSenderService.sendEmailVerifiedEmail([user.email], user.name);

    return endpointSuccess(res);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const [rows]: any[] = await pool.execute(
      "SELECT * FROM user WHERE email = ?",
      [email],
    );
    const user = rows[0];
    if (
      !user ||
      (user.password && !(await bcrypt.compare(password, user.password)))
    ) {
      return endpointBadRequest(res, "Invalid credentials");
    }

    // Create access token
    const accessToken = await generateToken(user);

    // Create refresh token
    const userTokenService: UserTokenService = diManagerV2.get(
      SERVICE_TOKEN.USER_TOKEN,
    );
    const refreshToken: string = await userTokenService.create(
      user.id,
      TokenType.REFRESH_TOKEN,
      Constants.REFRESH_TOKEN_TTL,
      JSON.stringify({}),
    );

    return res.json({ token: accessToken, refreshToken });
  } catch (error: any) {
    return endpointError(res, error);
  }
});

// Get user details
router.get("/me", authenticateToken, async (req: any, res) => {
  try {
    if (!req?.user?.id)
      return endpointError(res, new Error("Fail to extract user") as any);
    const userService = diManager.get(SERVICE_TOKEN.USER);
    const user = await userService.getUserById(req.user.id);
    if (!user) return endpointBadRequest(res, "User not found");

    const userRoleService: UserRoleService = diManagerV2.get(
      SERVICE_TOKEN.USER_ROLE,
    );
    const userRoles = await userRoleService.getByUserId(req.user.id, true);
    return res.json({ ...user, roles: userRoles });
  } catch (error: any) {
    return endpointError(res, error);
  }
});

router.post("/change-pwd", authenticateToken, async (req: any, res) => {
  try {
    const userId = req?.user?.id;
    const { oldPassword, newPassword } = req.body;
    const error: any =
      isStringError(oldPassword, "oldPassword") ||
      isStringError(newPassword, "newPassword");
    if (error) return endpointError(res, error);
    const userService = diManager.get(SERVICE_TOKEN.USER);
    const user = await userService.getUserWithPasswordById(userId);

    const oldPasswordCorrect = await bcrypt.compare(oldPassword, user.password);
    if (!oldPasswordCorrect)
      return endpointBadRequest(res, "Old password is incorrect");

    const newPasswordHashed = await bcrypt.hash(newPassword, 10);

    await userService.updatePassword(userId, newPasswordHashed);
    return endpointSuccess(res);
  } catch (err: any) {
    return endpointError(req, err);
  }
});

router.post(
  "/user/pwd/set",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { pwd, userId } = req.body;
      const error: any =
        isStringError(pwd, "pwd") || isStringError(userId, "userId");
      if (error) return endpointError(res, error);

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const newPasswordHashed = await bcrypt.hash(pwd, 10);
      await userService.updatePassword(userId, newPasswordHashed);
      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

router.post(
  "/user/pwd/set-random",
  authenticateToken,
  authorizeRoles(["admin"]),
  async (req, res) => {
    try {
      const { userId } = req.body;
      const error: any = isStringError(userId, "userId");
      if (error) return endpointError(res, error);
      const passwordLength = 16;
      const pwd = randomBytes(passwordLength)
        .toString("base64")
        .slice(0, passwordLength);

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const user = await userService.getUserById(userId);
      if (!user) return endpointBadRequest(res, "User not found");

      const newPasswordHashed = await bcrypt.hash(pwd, 10);
      await userService.updatePassword(userId, newPasswordHashed);

      const mailService: MailSenderService = diManagerV2.get(
        SERVICE_TOKEN.MAIL_SENDER,
      );
      mailService.sendResetRandomPasswordEmail(user.email, pwd);

      return endpointSuccess(res);
    } catch (err: any) {
      return endpointError(res, err);
    }
  },
);

router.post("/user/forget-pwd", async (req, res) => {
  try {
    const { email } = req.body;
    const error: any = isStringError(email, "email");
    if (error) return endpointError(res, error);

    const userModel = diManager.get(SERVICE_TOKEN.USER).getModel();
    const user = await userModel.findOne({
      where: { email },
    });
    if (!user) return endpointBadRequest(res, "User not found");

    const userTokenService = diManagerV2.get(SERVICE_TOKEN.USER_TOKEN);
    const token = await userTokenService.create(
      user.id,
      TokenType.PASSWORD_RESET,
      3600000,
      {},
    );
    const resetUrl = `${
      process.env.CLIENT_URL
    }/reset-password?token=${encodeURIComponent(
      token,
    )}&email=${encodeURIComponent(user.email)}`;

    const mailSenderService = diManagerV2.get(SERVICE_TOKEN.MAIL_SENDER);
    mailSenderService.sendResetPasswordEmail([user.email], resetUrl);
    return endpointSuccess(res);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

router.post("/user/forget-pwd/verify", async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;
    const error: any =
      isStringError(email, "email") ||
      isStringError(token, "token") ||
      isStringError(newPassword, "newPassword");
    if (error) return endpointError(res, error);

    const userService = diManager.get(SERVICE_TOKEN.USER);
    const userServiceModel = userService.getModel();
    const user = await userServiceModel.findOne({
      where: { email },
    });
    if (!user) return endpointBadRequest(res, "User not found");

    const userTokenService = diManager.get(SERVICE_TOKEN.USER_TOKEN);
    const result = await userTokenService.verify(
      user.id,
      TokenType.PASSWORD_RESET,
      token,
    );
    if (!result) return endpointBadRequest(res, "Link expired");

    const newPasswordHashed = await bcrypt.hash(newPassword, 10);
    await userService.updatePassword(user.id, newPasswordHashed);
    return endpointSuccess(res);
  } catch (err: any) {
    return endpointError(res, err);
  }
});

// Refresh access token & refresh token
router.post("/user/auth/refresh", async (req, res) => {
  try {
    const { refreshToken, user } = req.body;
    if (!refreshToken || !user)
      return endpointBadRequest(res, "Refresh token or user missing");

    const userTokenService: UserTokenService = diManagerV2.get(
      SERVICE_TOKEN.USER_TOKEN,
    );

    const verified = await userTokenService.verify(
      user.id,
      TokenType.REFRESH_TOKEN,
      refreshToken,
    );
    if (!verified) return endpointBadRequest(res, "Refreshing token failed");

    // Delete old refresh tokens
    await userTokenService.invalidateTokens(user.id, TokenType.REFRESH_TOKEN);

    // Create access token
    const accessToken = await generateToken(user);

    // Create refresh token
    const newRefreshToken: string = await userTokenService.create(
      user.id,
      TokenType.REFRESH_TOKEN,
      Constants.REFRESH_TOKEN_TTL,
      JSON.stringify({}),
    );

    return res.json({ token: accessToken, refreshToken: newRefreshToken });
  } catch (err: any) {
    return endpointError(res, err);
  }
});
