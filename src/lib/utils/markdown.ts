import { MdProcessor } from '@jazzymcjazz/mdsvelte';
import remarkGfm from 'remark-gfm';

let initialized = false;

export function ensureMarkdownPlugins() {
	if (initialized) return;
	initialized = true;
	MdProcessor.setGlobalPlugins({ remarkPlugins: [remarkGfm] });
}

ensureMarkdownPlugins();
