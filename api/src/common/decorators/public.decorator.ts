import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'carryMe:isPublic';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
