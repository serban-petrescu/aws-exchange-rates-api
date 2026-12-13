import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import type { Request, Response } from 'lambda-api';
import api from 'lambda-api';
import pino from 'pino';
import { pinoLambdaDestination } from 'pino-lambda';

import { NotFoundError, RateRepository } from './rate-repository';

const logger = pino({}, pinoLambdaDestination());
const repo = new RateRepository();

const app = api();

app.get('/dates/:date/rates', async function (request: Request, response: Response) {
    const { date = '' } = request.params;
    const { from = '', to = '' } = request.query;
    try {
        const rate = await repo.getDirectRate(date, from, to);
        response.type('text');
        response.send(rate + '');
        logger.info(`Read rate for ${date} from ${from} to ${to}.`);
    } catch (err) {
        if (err instanceof NotFoundError) {
            response.sendStatus(404);
            logger.info(`Did not find rate for ${date} from ${from} to ${to}.`);
        } else {
            response.sendStatus(500);
            logger.error({ err }, `Unable to read rate for ${date} from ${from} to ${to}.`);
        }
    }
});

// Node.js 24+ Lambda runtimes reject 3-arity (callback) handlers, so app.run must not be exported directly.
export const handler = (event: APIGatewayProxyEvent, context: Context) => app.run(event, context);
