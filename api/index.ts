import { createApp } from '../server/app.ts';
import { openDatabase, openVerifier } from '../server/config.ts';

export default createApp(openDatabase(), openVerifier());
