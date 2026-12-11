import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import type { AuthUser } from '../domain';
import type { Request } from 'express';

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<Request & { user: AuthUser }>();
    return request.user;
  },
);
