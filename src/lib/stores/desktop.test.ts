import { describe, it, expect } from 'vitest';
import {
	FolderOpen,
	Terminal,
	File,
	FileText,
	Image,
	Music,
	Code,
	Settings,
	CalendarClock,
	LayoutGrid,
	Trophy
} from 'lucide-svelte';
import { defaultFiles, serializeIcon, deserializeIcon } from './desktop';

describe('desktop store icon allowlist', () => {
	it('serializes and deserializes default file icons', () => {
		expect(defaultFiles).toHaveLength(2);
		expect(serializeIcon(FolderOpen)).toBe('FolderOpen');
		expect(serializeIcon(Terminal)).toBe('Terminal');
		expect(deserializeIcon('FolderOpen')).toBe(FolderOpen);
		expect(deserializeIcon('Terminal')).toBe(Terminal);
	});

	it('supports all context-menu selectable desktop icons', () => {
		const menuIcons = [
			['FolderOpen', FolderOpen],
			['File', File],
			['FileText', FileText],
			['Image', Image],
			['Music', Music],
			['Code', Code],
			['Terminal', Terminal],
			['Settings', Settings]
		] as const;

		for (const [name, component] of menuIcons) {
			expect(serializeIcon(component)).toBe(name);
			expect(deserializeIcon(name)).toBe(component);
		}
	});

	it('supports page bookmark icons for desktop shortcuts', () => {
		expect(serializeIcon(CalendarClock)).toBe('CalendarClock');
		expect(deserializeIcon('CalendarClock')).toBe(CalendarClock);
		expect(serializeIcon(LayoutGrid)).toBe('LayoutGrid');
		expect(deserializeIcon('LayoutGrid')).toBe(LayoutGrid);
		expect(serializeIcon(Trophy)).toBe('Trophy');
		expect(deserializeIcon('Trophy')).toBe(Trophy);
	});

	it('returns undefined for missing or unknown icons', () => {
		expect(serializeIcon(undefined)).toBeUndefined();
		expect(deserializeIcon(undefined)).toBeUndefined();
		expect(deserializeIcon('NonExistentIcon')).toBeUndefined();
	});
});
