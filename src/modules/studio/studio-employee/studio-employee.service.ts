import bcrypt from "bcrypt";
import { Op } from "sequelize";
import { Constants } from "../../../../consts.js";
import { User } from "../../../../db/model_registry.js";
import { isStringError } from "../../../../helper/endpoint_validator.js";
import { diManager, diManagerV2 } from "../../../../main.js";
import {
  DiToken,
  SERVICE_TOKEN,
} from "../../../../modules/core/service-token.js";
import { MailSenderService } from "../../../../modules/mail-sender/mail-sender.service.js";
import { LANGUAGE } from "../../../enums/language.enum.js";
import { ErrorEnum, newError } from "../../errors/error.enum.js";
import { EventBusService } from "../../events/event-bus.service.js";
import { EventTypes } from "../../events/event-types.js";
import { ServiceService } from "../../service/service/service_service.js";
import { UserRoleService } from "../../user-role/user-role.service.js";
import { TokenType, UserToken } from "../../user-token/user-token.model.js";
import { UserTokenService } from "../../user-token/user-token.service.js";
import { Studio } from "../studio_model.js";
import { SUPPORT_ROLE_SLUG } from "../../support-access/support-access.constants.js";
import type { SupportAccessService } from "../../support-access/support-access.service.js";
import { StudioRole } from "../../studio-role/studio-role.model.js";
import { StudioEmployee } from "./studio-employee.model.js";

export interface StudioEmployeeActor {
  id: string;
}

export interface UpdateStudioEmployeeInput {
  studioId: string;
  employeeId: string;
  role: string;
  actorId: string;
  alias?: string | null;
  description?: string | null;
}

interface InvitationMetadata {
  studioId: string;
  inviter: string;
  assignAllServices?: boolean;
  assignAllWorkingTimes?: boolean;
  alias?: string;
  description?: string;
}

export class StudioEmployeeService {
  async getOwnerOfStore(studioId: string) {
    try {
      const studio = await Studio.findByPk(studioId);
      if (!studio) throw newError(ErrorEnum.NotFound);    

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const ownerUser = await userService.getUserById(
        studio.createdBy,
      );
      const ownerRelationship = await StudioEmployee.findOne({
        where: {
          studioId,
          employeeId: studio.createdBy,
        }
      })
      if (!ownerRelationship) throw newError(ErrorEnum.NotFound);

      return {
        ...ownerUser,
        relationship: ownerRelationship,
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getOwnerEmail(studioId: string): Promise<string | null> {
    try {
      const owner = await this.getOwnerOfStore(studioId);
      if (owner) {
        const userService = diManager.get(SERVICE_TOKEN.USER);
        const ownerUser = await userService.getUserById(owner.employeeId);
        if (ownerUser?.emailVerified) return ownerUser?.email;
      }
      return null;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getById(id: string) {
    try {
      return await StudioEmployee.findByPk(id);
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByStudioEmployee(studioId: string, employeeId: string) {
    try {
      return await StudioEmployee.findOne({
        where: {
          employeeId: employeeId,
          studioId: studioId,
        },
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getByEmployeeId(employeeId: string) {
    try {
      return await StudioEmployee.findAll({
        where: { employeeId: employeeId },
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  /**
   * Ids of the reserved support role(s) of a studio. Support accounts are
   * temporary and must never show up as regular staff (staff list, employee
   * count for plan limits, ...).
   */
  private async supportStudioRoleIds(studioId: string): Promise<string[]> {
    const roles = (await StudioRole.findAll({
      where: { studioId, slug: SUPPORT_ROLE_SLUG },
      attributes: ["id"],
      raw: true,
    })) as { id: string }[];

    return roles.map((role) => role.id);
  }

  async getByStudioId(studioId: string) {
    try {
      const supportRoleIds = await this.supportStudioRoleIds(studioId);

      const relationships = await StudioEmployee.findAll({
        where: supportRoleIds.length
          ? {
              studioId: studioId,
              [Op.or]: [
                { studioRoleId: null },
                { studioRoleId: { [Op.notIn]: supportRoleIds } },
              ],
            }
          : { studioId: studioId },
      });
      const employeeIds = relationships.map((se) => se.employeeId);
      const employees: any[] = await (User as any).findAll({
        where: {
          id: {
            [Op.in]: employeeIds,
          },
        },
      });
      return employees.map((e) => {
        const re = relationships.find((r) => r.employeeId === e.id);
        return {
          ...e.get({ plain: true }),
          relationShip: re?.get({ plain: true }) ?? {},
        };
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async isEmployeeInStudio(employeeId: string, studioId: string) {
    try {
      const relationships = await StudioEmployee.findAll({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      return relationships.length;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async insertEmployee(
    employeeId: string,
    studioId: string,
    alias?: string | null,
    description?: string | null,
  ) {
    try {
      if (await this.isEmployeeInStudio(employeeId, studioId))
        throw new Error("Already assigned");

      return await StudioEmployee.create({
        employeeId: employeeId,
        studioId: studioId,
        alias: alias ?? null,
        description: description ?? null,
      });
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async insertPlaceholderEmployee(
    actor: StudioEmployeeActor,
    studioId: string,
    name: string,
    email: string | null,
    alias: string,
    description: string,
    assignAllWorkingTimes: boolean,
    assignAllServices: boolean,
  ) {
    try {
      const error =
        isStringError(studioId, "studioId") ||
        isStringError(actor.id, "actor.id");
      if (error) throw new Error(String(error));

      const studioService = diManagerV2.get(DiToken.STUDIO);
      const studio = await studioService.getById(studioId);
      if (!studio) throw newError(ErrorEnum.NotFound);

      const actorId = actor.id;
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      let user;
      let userEmailExisted = false;
      // If email is provided, check if employee is already assigned
      if (email) {
        user = await userModel.findOne({
          where: { email },
        });
      }

      // User existed, check if the user is already assigned to the studio
      if (user) {
        if (await this.isEmployeeInStudio(user.id, studioId)) {
          throw new Error(
            "A team member with the provided email is already assigned",
          );
        }
        userEmailExisted = true;
      } else {
        user = await userModel.create({ name });
        const userRoleService: UserRoleService = diManagerV2.get(
          DiToken.USER_ROLE,
        );
        await userRoleService.assignByLevel(
          user.id,
          Constants.ROLE_MANAGER_LEVEL,
          actor.id,
        );
        await userRoleService.assignByLevel(
          user.id,
          Constants.ROLE_CUSTOMER_LEVEL,
          actor.id,
        );
      }

      // Send invitation email
      if (email) {
        const actorFull = await userModel.findByPk(actor.id);
        const userTokenService: UserTokenService = diManagerV2.get(
          DiToken.USER_TOKEN,
        );
        const token = await userTokenService.create(
          user.id,
          TokenType.STUDIO_MEMBER_INVITATION,
          Constants.STUDIO_MEMBER_TOKEN_TTL,
          {
            studioId,
            userEmailExisted,
            inviter: actorFull.id,
            alias,
            description,
            assignAllWorkingTimes,
            assignAllServices,
            link: false,
          },
        );
        const inviteUrl = `${process.env.CLIENT_URL}/invitation?token=${encodeURIComponent(
          token,
        )}&email=${encodeURIComponent(email)}&pwd=${userEmailExisted === false}&uId=${user.id}`;
        const mailSenderService: MailSenderService = diManagerV2.get(
          DiToken.MAIL_SENDER,
        );
        await mailSenderService.sendStudioMemberInvitationEmail(
          [email],
          actorFull.name,
          studio.name,
          inviteUrl,
          actorFull.language,
        );
      }
      
      // Since the email existed, we only send the invitation email and do not create the relationship immediately
      if (userEmailExisted) return { relationship: {}, userEmailExisted };

      // Create the relationship
      const relationship = await this.insertEmployee(
        user.id,
        studioId,
        alias,
        description,
      );

      // Assign working time initially
      if (assignAllWorkingTimes) {
        const seWorkingTimeService = diManagerV2.get(
          DiToken.StudioEmployeeWorkingTime,
        );

        await seWorkingTimeService.assignInitialWorkingTime(
          studioId,
          relationship.id,
        );
      }

      // Assign service & extras initially
      if (assignAllServices) {
        await this.assignAllServices(studioId, user.id, actorId);
      }

      //  Fire event
      const eventBusService: EventBusService = diManagerV2.get(
        DiToken.EVENT_BUS,
      );
      eventBusService.emit(EventTypes.Employee.Added, relationship);
      return relationship;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async removeEmployee(employeeId: string, studioId: string) {
    try {
      const relationShip = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      if (!relationShip) throw newError(ErrorEnum.NotFound);

      const studio = await Studio.findByPk(studioId);
      if (!studio) throw newError(ErrorEnum.NotFound);
      if (studio.createdBy === employeeId)
        throw new Error("Can't remove owner");

      // Delete all assigned services and serviceExtras
      const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
      const servicesV2: any[] = await serviceService.getByStudio(studioId);
      const serviceEmployeeService = diManagerV2.get(DiToken.SERVICE_EMPLOYEE);
      const serviceExtraEmployeeService = diManagerV2.get(
        DiToken.SERVICE_EXTRA_EMPLOYEE,
      );
      const assignedServices = servicesV2.find(
        (e) => e?.employee?.id === employeeId,
      );
      const seId: string[] = [];
      const seeId: string[] = [];
      for (const sc of assignedServices.serviceCatalogs) {
        for (const sg of sc.serviceGroups) {
          for (const s of sg.services) {
            seId.push(s.id);
            for (const se of s.serviceExtras) {
              seeId.push(se.id);
            }
          }
        }
      }
      await Promise.all(
        seId.map((id) =>
          serviceEmployeeService.delete(
            { serviceId: id, employeeId: employeeId },
            false,
          ),
        ),
      );
      await Promise.all(
        seeId.map((id) =>
          serviceExtraEmployeeService.delete(
            { serviceExtraId: id, employeeId: employeeId },
            false,
          ),
        ),
      );

      // Delete the relationship
      await relationShip.destroy();

      // A removed support account must lose its grant too, otherwise the
      // leftover grant would keep showing a countdown for a non-member.
      const supportAccessService: SupportAccessService = diManagerV2.get(
        DiToken.SUPPORT_ACCESS,
      );
      await supportAccessService.dropAccessForMembership(studioId, employeeId);

      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async updateRelationship(input: UpdateStudioEmployeeInput) {
    try {
      const { studioId, employeeId, alias, description } = input;
      const error =
        isStringError(studioId, "studioId") ||
        isStringError(employeeId, "employeeId");
      if (error) throw new Error(String(error));
      const relationshipToUpdate = await StudioEmployee.findOne({
        where: {
          studioId: studioId,
          employeeId: employeeId,
        },
      });
      if (!relationshipToUpdate) throw newError(ErrorEnum.NotFound);

      relationshipToUpdate.alias = alias ?? "";
      relationshipToUpdate.description = description ?? "";
      await relationshipToUpdate.save();
      return relationshipToUpdate;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async acceptInvitation(
    token: string,
    userId: string,
    email: string,
    password?: string,
  ) {
    try {
      const error =
        isStringError(token, "token") ||
        isStringError(userId, "userId") ||
        isStringError(email, "email");
      if (error) throw new Error(String(error));

      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );

      if (!userToken) throw new Error("Invitation not found");
      // Check if there is an account associated with the email
      const {
        studioId,
        inviter,
        assignAllServices,
        assignAllWorkingTimes,
        alias,
        description,
      }: InvitationMetadata = JSON.parse(userToken.metadata);

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      let user = await userModel.findOne({ where: { email } });

      if (!user && isStringError(password))
        throw new Error("Password required");

      // Verify the token
      const verificationResult = await userTokenService.verify(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!verificationResult) throw new Error("Token verification failed");

      /**
       * DONE VALIDATION - START ASSIGNING THE ACCOUNT
       */
      const userRoleService: UserRoleService = diManagerV2.get(
        DiToken.USER_ROLE,
      );

      // Case 2.2.2.1: If account is already existed
      if (user) {
        // Create the relationship
        const relationship = await this.insertEmployee(
          user.id,
          studioId,
          alias ?? "",
          description ?? "",
        );
        // Assign working time initially
        if (assignAllWorkingTimes) {
          const seWorkingTimeService = diManagerV2.get(
            DiToken.StudioEmployeeWorkingTime,
          );
          await seWorkingTimeService.assignInitialWorkingTime(
            studioId,
            relationship.id,
          );
        }
        // Assign service & extras initially
        if (assignAllServices) {
          await this.assignAllServices(studioId, user.id, inviter);
        }
      }

      // Case 2.1.1: If no user is found with this account
      // then convert the placeholder account with this account
      if (!user) {
        user = await userModel.findByPk(userId);
        if (!user)
          throw new Error("Error can't find the created placeholder account");

        // Update password
        const passwordHashed = await bcrypt.hash(password as string, 10);
        await userService.updatePassword(userId, passwordHashed);

        // Set the email to the placeholder account
        user.email = email;
      }
      // Verify the email
      user.emailVerified = true;
      await user.save();

      // Set account role to manager & customer (if needed)
      await userRoleService.assignByLevel(
        userId,
        Constants.ROLE_MANAGER_LEVEL,
        inviter,
      );
      await userRoleService.assignByLevel(
        userId,
        Constants.ROLE_CUSTOMER_LEVEL,
        inviter,
      );

      // Notify inviter that the user has accepted the invitation
      const mailSenderService: MailSenderService = diManagerV2.get(
        DiToken.MAIL_SENDER,
      );
      const inviterUser = await userModel.findByPk(inviter);
      if (inviterUser.email) {
        const studio = await Studio.findByPk(studioId);
        if (!studio) throw newError(ErrorEnum.NotFound);
        await mailSenderService.sendStudioMemberInvitationAcceptanceEmail(
          [inviterUser.email],
          inviterUser?.name ?? "",
          user?.name,
          studio?.name,
          "invitor",
          inviterUser.language,
        );
        await mailSenderService.sendStudioMemberInvitationAcceptanceEmail(
          [user.email],
          inviterUser?.name ?? "",
          user?.name,
          studio?.name,
          "invitee",
          user.language,
        );
      }

      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async declineInvitation(token: string, userId: string, email: string) {
    try {
      const error =
        isStringError(token, "token") ||
        isStringError(userId, "userId") ||
        isStringError(email, "email");
      if (error) throw new Error(String(error));

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const user = await userModel.findByPk(userId);
      if (!user) throw new Error("Error user not found");

      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );

      if (!userToken) throw newError(ErrorEnum.NotFound);

      // Extract metadata
      const { studioId, inviter }: InvitationMetadata = JSON.parse(
        userToken.metadata,
      );

      // Verify the token
      const verificationResult = await userTokenService.verify(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!verificationResult) throw new Error("Token verification failed");

      // Notify inviter that the user has declined the invitation
      const mailSenderService: MailSenderService = diManagerV2.get(
        DiToken.MAIL_SENDER,
      );
      const inviterUser = await userModel.findByPk(inviter);
      if (inviterUser.email) {
        const studio = await Studio.findByPk(studioId);
        await mailSenderService.sendStudioMemberInvitationDeclineEmail(
          [inviterUser.email],
          inviterUser?.name ?? "",
          user?.name ?? "Unknown user",
          studio?.name ?? "Unknown studio",
          (inviter as any).language,
        );
      }
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async emailExisted(email: string) {
    try {
      if (!email) throw new Error("Email required");
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService?.getModel();
      const user = await userModel.findOne({ where: { email } });
      return !!user;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async parseInvitation(token: string, userId: string, email: string) {
    try {
      const userToken = await this.getInvitation(token, userId);
      if (!userToken) throw new Error("Invitation not found");
      // Extract metadata
      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const { studioId, inviter }: InvitationMetadata = JSON.parse(
        userToken.metadata,
      );

      const studio = await Studio.findByPk(studioId);
      if (!studio) throw newError(ErrorEnum.NotFound);
      const inviterUser = await userModel.findByPk(inviter);

      const inviteeUser = await userModel.findOne({ where: { email } });
      return {
        inviter: inviterUser.name,
        studio: studio.name,
        userExisted: !!inviteeUser,
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getInvitation(token: string, userId: string) {
    try {
      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const userToken = await userTokenService.findToken(
        userId,
        TokenType.STUDIO_MEMBER_INVITATION,
        token,
      );
      if (!userToken) return null;
      return userToken;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async getPendingInvitations(studioId: string) {
    try {
      const error = isStringError(studioId, "studioId");
      if (error) throw new Error(String(error));

      const now = new Date();
      const tokens = await UserToken.findAll({
        where: {
          type: TokenType.STUDIO_MEMBER_INVITATION,
          usedAt: null,
          metadata: { [Op.like]: `%"studioId":"${studioId}"%` },
        },
        order: [["createdAt", "DESC"]],
      });

      const invitations = tokens
        .map((t) => ({
          token: t,
          metadata: t.metadata
            ? (JSON.parse(t.metadata) as InvitationMetadata & {
                userEmailExisted?: boolean;
              })
            : null,
        }))
        .filter(({ metadata }) => metadata?.studioId === studioId);

      const userIds = new Set<string>();
      for (const { token, metadata } of invitations) {
        userIds.add(token.userId);
        if (metadata?.inviter) userIds.add(metadata.inviter);
      }

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const users: any[] = await userModel.findAll({
        where: { id: { [Op.in]: [...userIds] } },
        attributes: ["id", "name", "email"],
      });
      const userById = new Map(users.map((u) => [u.id, u]));

      const items = invitations.map(({ token, metadata }) => {
        const invitee = userById.get(token.userId);
        const inviter = metadata?.inviter
          ? userById.get(metadata.inviter)
          : undefined;
        return {
          id: token.id,
          inviteeId: token.userId,
          inviteeName: invitee?.name ?? null,
          inviteeEmail: invitee?.email ?? null,
          inviterId: metadata?.inviter ?? null,
          inviterName: inviter?.name ?? null,
          alias: metadata?.alias ?? null,
          description: metadata?.description ?? null,
          assignAllServices: metadata?.assignAllServices ?? false,
          assignAllWorkingTimes: metadata?.assignAllWorkingTimes ?? false,
          userEmailExisted: metadata?.userEmailExisted ?? false,
          createdAt: token.createdAt,
          expiresAt: token.expiresAt,
          isExpired: token.expiresAt <= now,
        };
      });

      return {
        invitations: items,
        expiredRetentionDays: Constants.EXPIRED_INVITATION_RETENTION_DAYS,
      };
    } catch (err: any) {
      throw new Error(err);
    }
  }

  async linkEmail(
    relationshipId: string,
    email: string,
    actor: StudioEmployeeActor,
  ) {
    try {
      const relationship = await this.getById(relationshipId);
      if (!relationship) throw newError(ErrorEnum.NotFound);

      const userService = diManager.get(SERVICE_TOKEN.USER);
      const userModel = userService.getModel();
      const user = await userModel.findOne({
        where: { email },
      });
      if (user) throw new Error("Email existed");

      const employeeUser = await userModel.findByPk(relationship.employeeId);
      if (!employeeUser) throw new Error("Team member user not found");
      if (employeeUser.email)
        throw new Error("Team member already linked with an email");

      const studioService = diManagerV2.get(DiToken.STUDIO);
      const studio = await studioService.getById(relationship.studioId);

      // Send invitation email
      const actorFull = await userModel.findOne({ where: { id: actor.id } });
      const userTokenService: UserTokenService = diManagerV2.get(
        DiToken.USER_TOKEN,
      );
      const token = await userTokenService.create(
        employeeUser.id,
        TokenType.STUDIO_MEMBER_INVITATION,
        Constants.STUDIO_MEMBER_TOKEN_TTL,
        {
          studioId: studio.id,
          userEmailExisted: false,
          inviter: actorFull.id,
          alias: relationship.alias,
          description: relationship.description,
          assignAllWorkingTimes: false,
          assignAllServices: false,
          link: true,
        },
      );
      const inviteUrl = `${process.env.CLIENT_URL}/invitation?token=${encodeURIComponent(
        token,
      )}&email=${encodeURIComponent(email)}&pwd=${true}&uId=${employeeUser.id}`;
      const mailSenderService: MailSenderService = diManagerV2.get(
        DiToken.MAIL_SENDER,
      );
      await mailSenderService.sendStudioMemberInvitationEmail(
        [email],
        actorFull.name,
        studio.name,
        inviteUrl,
        actorFull.language || LANGUAGE.GERMAN,
      );
      return true;
    } catch (err: any) {
      throw new Error(err);
    }
  }

  // Assign every service & extra of the studio to the employee
  private async assignAllServices(
    studioId: string,
    employeeId: string,
    actorId: string,
  ) {
    const serviceService: ServiceService = diManagerV2.get(DiToken.SERVICE);
    const serviceEmployeeService = diManagerV2.get(DiToken.SERVICE_EMPLOYEE);
    const serviceExtraEmployeeService = diManagerV2.get(
      DiToken.SERVICE_EXTRA_EMPLOYEE,
    );
    const { services, serviceExtras } =
      await serviceService.getAllServicesByStudio(studioId);
    await serviceEmployeeService.multiUpdate({
      studioId,
      changedServices: services.map((s: any) => ({
        employeeId,
        serviceId: s.id,
        durationInMinutes: s.durationInMinutes,
        price: s.price,
      })),
      actorId,
    });
    await serviceExtraEmployeeService.multiUpdate({
      studioId,
      changedServices: serviceExtras.map((se: any) => ({
        employeeId,
        serviceExtraId: se.id,
        durationInMinutes: se.durationInMinutes,
        price: se.price,
      })),
      actorId,
    });
  }
}

/**
 * @deprecated
 */
export async function deleteRelationship(id: string) {
  try {
    await StudioEmployee.destroy({
      where: {
        id: id,
      },
    });
    return true;
  } catch (err: any) {
    throw new Error(err);
  }
}
