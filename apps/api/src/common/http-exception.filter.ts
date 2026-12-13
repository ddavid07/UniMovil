import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { normalizeApiError, type ApiErrorResponse } from '@unimovil/contracts';
import { randomUUID } from 'node:crypto';

interface HttpResponse {
  status(code: number): HttpResponse;
  json(body: ApiErrorResponse): void;
}

export function publicException(error: unknown) {
  const status = error instanceof HttpException ? error.getStatus() : 500;
  const payload = error instanceof HttpException ? error.getResponse() : undefined;
  const body = normalizeApiError(
    status,
    error instanceof HttpException && 'businessCode' in error
      ? { code: error.businessCode }
      : payload,
  );
  return { status, body };
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);
  catch(error: unknown, host: ArgumentsHost) {
    const { status, body } = publicException(error);
    const requestId = randomUUID();
    if (status >= 500) this.logger.error({ requestId, status, code: body.code });
    const method = host.switchToHttp().getRequest<{ method: string }>().method;
    const safe = ['GET', 'HEAD', 'OPTIONS'].includes(method);
    host
      .switchToHttp()
      .getResponse<HttpResponse>()
      .status(status)
      .json({ ...body, requestId, retryable: body.retryable && safe });
  }
}
