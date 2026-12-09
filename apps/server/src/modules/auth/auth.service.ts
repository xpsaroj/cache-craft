import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { hashPassword, verifyPassword } from 'src/common/utils/password.util';
import { UsersRepository } from 'src/modules/users/users.repository';
import { SessionsService } from '../sessions/sessions.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly jwtService: JwtService,
    private readonly sessionsService: SessionsService,
  ) { }

  private async createAuthSession(user: {
    id: string;
    role: string;
  }) {
    const payload = {
      sub: user.id,
      role: user.role,
    };

    const [accessToken, session] = await Promise.all([
      this.jwtService.signAsync(payload),
      this.sessionsService.createSession(user.id),
    ]);

    return {
      accessToken,
      refreshToken: session.refreshToken,
      refreshTokenExpiresIn: session.expiresIn,
    };
  }

  async register(dto: RegisterDto) {
    const existingUser = await this.usersRepository.findUserByEmail(dto.email)

    if (existingUser) {
      throw new ConflictException("User already exists.")
    }

    const user = await this.usersRepository.createUser({
      ...dto,
      passwordHash: await hashPassword(dto.password),
    })

    return this.createAuthSession(user);
  }

  async login(dto: LoginDto) {
    const user = await this.usersRepository.findUserByEmail(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const passwordMatch = await verifyPassword(dto.password, user.passwordHash)

    if (!passwordMatch) {
      throw new UnauthorizedException("Invalid credentials.")
    }

    return this.createAuthSession(user);
  }

  async refresh(refreshToken: string) {
    const session = await this.sessionsService.rotateRefreshToken(refreshToken);

    const user = await this.usersRepository.findUserById(session.userId);

    if (!user) {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      role: user.role,
    });

    return {
      accessToken,
      refreshToken: session.refreshToken,
      refreshTokenExpiresIn: session.expiresIn,
    };
  }

  async logout(refreshToken: string, userId: string): Promise<void> {
    await this.sessionsService.revokeSession(refreshToken, userId);
  }

  async logoutAll(userId: string): Promise<void> {
    await this.sessionsService.revokeAllSessions(userId);
  }
}
