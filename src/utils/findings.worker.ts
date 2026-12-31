import { inspect } from './findings';
import { DataSource } from './types';

self.onmessage = ({ data }: MessageEvent<DataSource>) => self.postMessage(inspect(data));
