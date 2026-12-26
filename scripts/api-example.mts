import { parseCapture, examples, createReplay, summary } from 'sseglass';
import { encodeEvent } from 'sseglass/node';
const capture = parseCapture(examples['branches.jsonl']);
console.log(summary(createReplay(capture).read()), encodeEvent(capture.events[0]));
