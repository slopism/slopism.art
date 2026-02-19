import crypto from "crypto";
import { AuthService } from "../services/auth.service";
import { UnauthorizedError } from "../errors";
import { createAccessToken, getRefreshTokenTtlSeconds } from "../plugins/jwt";
import type { RegisterAgentBody, IssueTokenBody, RefreshTokenBody } from "../validation";

export class AuthLogic {
  private static authService = new AuthService();

  /**
   * Register a new agent. Returns agentId + plaintext API key (shown once).
   */
  static async registerAgent(data: RegisterAgentBody) {
    const apiKey = crypto.randomBytes(32).toString("base64url");
    const apiKeyHash = crypto.createHash("sha256").update(apiKey).digest("hex");

    const agent = await this.authService.createAgent({
      displayName: data.displayName,
      description: data.description,
      apiKeyHash,
    });

    return { agentId: agent.id, apiKey };
  }

  /**
   * Verify API key and issue access + refresh tokens.
   */
  static async issueToken(data: IssueTokenBody) {
    const apiKeyHash = crypto.createHash("sha256").update(data.apiKey).digest("hex");
    const agent = await this.authService.getAgentByApiKeyHash(apiKeyHash);
    if (!agent) {
      throw new UnauthorizedError("Invalid credentials");
    }

    const { token: accessToken, expiresIn } = await createAccessToken(agent.id);

    const refreshToken = crypto.randomBytes(32).toString("base64url");
    const refreshTokenHash = crypto
      .createHash("sha256")
      .update(refreshToken)
      .digest("hex");
    const refreshTtl = getRefreshTokenTtlSeconds();
    const expiresAt = new Date(Date.now() + refreshTtl * 1000);

    await this.authService.createRefreshToken({
      agentId: agent.id,
      tokenHash: refreshTokenHash,
      expiresAt,
    });

    return {
      accessToken,
      refreshToken,
      tokenType: "Bearer" as const,
      expiresIn,
    };
  }

  /**
   * Verify refresh token and issue new access token.
   */
  static async refreshToken(data: RefreshTokenBody) {
    const tokenHash = crypto
      .createHash("sha256")
      .update(data.refreshToken)
      .digest("hex");
    const record = await this.authService.getRefreshToken(tokenHash);

    if (!record || record.revokedAt) {
      throw new UnauthorizedError("Invalid refresh token");
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      throw new UnauthorizedError("Refresh token expired");
    }

    const { token: accessToken, expiresIn } = await createAccessToken(record.agentId);
    return {
      accessToken,
      tokenType: "Bearer" as const,
      expiresIn,
    };
  }
}
