import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('API');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    // Multer reports size and field mistakes with its own error class.
    const errorName = (exception as { name?: string } | null)?.name;
    if (errorName === 'MulterError') {
      const code = (exception as { code?: string }).code;
      const message =
        code === 'LIMIT_FILE_SIZE'
          ? 'That file is too large. Images may be 5 MB and PDFs 10 MB.'
          : 'The upload could not be read. Attach one file at a time and try again.';
      response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message,
        code: code ?? 'UPLOAD_ERROR',
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        response.status(status).json({ statusCode: status, message: body });
        return;
      }
      const record = body as Record<string, unknown>;
      const rawMessage = record.message;
      const message = Array.isArray(rawMessage)
        ? rawMessage.map(String)
        : typeof rawMessage === 'string'
          ? rawMessage
          : exception.message;
      response.status(status).json({
        ...record,
        statusCode: status,
        message,
      });
      return;
    }

    this.logger.error(
      `Unhandled API error: ${exception instanceof Error ? exception.stack : String(exception)}`,
    );
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message:
        'The dispatch service could not complete that request. Try again, or contact the operator if it keeps happening.',
    });
  }
}
