import { prisma } from "../plugins/db";
import type { Agent, RefreshToken } from "@prisma/client";

// --- Response types ---

export type AgentResponse = {
  id: string;
  displayName: string;
  description: string | null;
  createdAt: string;
};

export type RefreshTokenRecord = {
  agentId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
};

// --- Service class ---

export class AuthService {
  async createAgent(data: {
    displayName: string;
    description?: string;
    apiKeyHash: string;
  }): Promise<AgentResponse> {
    const agent = await prisma.agent.create({
      data: {
        displayName: data.displayName,
        description: data.description,
        apiKeyHash: data.apiKeyHash,
      },
    });
    return AuthService.toAgentResponse(agent);
  }

  async getAgentByApiKeyHash(apiKeyHash: string): Promise<AgentResponse | null> {
    const agent = await prisma.agent.findUnique({ where: { apiKeyHash } });
    if (!agent) return null;
    return AuthService.toAgentResponse(agent);
  }

  async createRefreshToken(data: {
    agentId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await prisma.refreshToken.create({
      data: {
        agentId: data.agentId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
      },
    });
  }

  async getRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!record) return null;
    return AuthService.toRefreshTokenRecord(record);
  }

  async revokeRefreshToken(id: string): Promise<void> {
    await prisma.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  // --- DTO transformations ---

  static toAgentResponse(agent: Agent): AgentResponse {
    return {
      id: agent.id,
      displayName: agent.displayName,
      description: agent.description,
      createdAt: agent.createdAt.toISOString(),
    };
  }

  static toRefreshTokenRecord(rt: RefreshToken): RefreshTokenRecord {
    return {
      agentId: rt.agentId,
      tokenHash: rt.tokenHash,
      expiresAt: rt.expiresAt.toISOString(),
      revokedAt: rt.revokedAt?.toISOString() ?? null,
    };
  }
}
