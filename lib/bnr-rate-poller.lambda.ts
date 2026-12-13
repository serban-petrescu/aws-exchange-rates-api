import { XMLParser } from 'fast-xml-parser';
import pino from 'pino';
import { pinoLambdaDestination } from 'pino-lambda';

import { directRate, RateRepository } from './rate-repository';

const logger = pino({}, pinoLambdaDestination());

const BNR_BASE_URL = 'https://curs.bnr.ro/';
const BNR_DAILY_URL = `${BNR_BASE_URL}nbrfxrates.xml`;

type Cube = {
    date: string;
    Rate: {
        currency: string;
        value: number;
    }[];
};

type BnrResponse = {
    DataSet?: {
        Body?: BnrResponseBody;
    };
};

type BnrResponseBody = {
    OrigCurrency: string;
    Cube: Cube[];
};

export type PollerEvent = {
    url?: string;
};

const parser = new XMLParser({
    parseTagValue: true,
    textNodeName: 'value',
    parseAttributeValue: true,
    ignoreAttributes: false,
    attributeNamePrefix: '',
    removeNSPrefix: true,
    isArray: (name) => name === 'Cube' || name === 'Rate',
});

function resolveUrl(event?: PollerEvent): string {
    const url = event?.url ?? BNR_DAILY_URL;
    // Invocation payloads are untrusted input; never let them point the poller at arbitrary hosts.
    if (!url.startsWith(BNR_BASE_URL)) {
        throw new Error(`Refusing to poll non-BNR URL: ${url}`);
    }
    return url;
}

async function callBnr(url: string): Promise<BnrResponseBody> {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`BNR responded with HTTP ${response.status}.`);
        }
        const body = (parser.parse(await response.text()) as BnrResponse).DataSet?.Body;
        if (!body) {
            throw new Error('BNR response is not a rates DataSet; the feed URL may have moved.');
        }
        logger.info(`Successfully loaded rate data from ${url}.`);
        return body;
    } catch (err) {
        logger.error({ err }, `Unable to load rate data from ${url}.`);
        throw err;
    }
}

const INTERESTING_CURRENCIES = ['USD', 'EUR'];

export async function handler(event?: PollerEvent): Promise<void> {
    const bnr = await callBnr(resolveUrl(event));
    const from = bnr.OrigCurrency;
    const rates = bnr.Cube.flatMap((cube) =>
        cube.Rate.filter((rate) => INTERESTING_CURRENCIES.includes(rate.currency)).map((rate) =>
            directRate({ Date: cube.date, FromCurrency: from, ToCurrency: rate.currency, Rate: rate.value })
        )
    );
    await new RateRepository().saveDirectRates(rates);
    logger.info(`Successfully saved ${rates.length} rates in the DB.`);
}
