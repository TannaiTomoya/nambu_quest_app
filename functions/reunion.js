import { gateway } from './team.js';

export const onRequest=context=>gateway(context,true);
