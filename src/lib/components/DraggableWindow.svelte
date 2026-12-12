<!-- @migration-task Error while migrating Svelte code: $$props is used together with named props in a way that cannot be automatically migrated. -->
<script lang="ts">
	import WindowButtons from './WindowButtons.svelte';
	import * as Card from '$lib/components/ui/card';
	import * as ContextMenu from '$lib/components/ui/context-menu';
	import { fade } from 'svelte/transition';
	import { cn } from '$lib/utils';
	import {
		desktopFiles,
		updateFilePosition,
		screensaverActive,
		hideFile,
		renameFile,
		updateFileIcon
	} from '$lib/stores/desktop';
	import { goto } from '$app/navigation';
	import {
		ExternalLink,
		Trash2,
		Pencil,
		FolderOpen,
		Palette,
		File as FileIcon,
		FileText,
		Music,
		Code,
		Terminal,
		Settings,
		Image as ImageIcon
	} from 'lucide-svelte';
	import File from './File.svelte';
	import { debugLog, screensaver, inactivityTimeout } from '$lib/stores/app';
	import { i18n } from '$lib/i18n/i18n.svelte';

	const minHeight = 300;
	const minWidth = 200;
	const breakpoint = 640;

	let {
		width = 0,
		height = 0,
		class: className,
		children
	}: {
		width?: number;
		height?: number;
		class?: string;
		children?: import('svelte').Snippet;
	} = $props();

	let fileSize = $derived(width < breakpoint ? 50 : 60);
	let dragging = $state(false);
	let resizing = $state(false);
	let defaultWidth = $derived(width < breakpoint ? minWidth : 400);
	let DraggableWidth = $state(400);
	let DraggableHeight = $state(minHeight);
	let DraggableX = $state(-1);
	let DraggableY = $state(-1);
	let initialized = $state(false);
	let isMaximized = $state(false);

	// Store previous state for restore
	let previousWidth = 400;
	let previousHeight = minHeight;
	let previousX = -1;
	let previousY = -1;

	// Drag state
	let isDraggingWindow = $state(false);
	let draggingFileId = $state<string | null>(null);
	let dragStartX = 0;
	let dragStartY = 0;
	let initialX = 0;
	let initialY = 0;
	let hasDragged = false;
	const dragThreshold = 5; // pixels to move before considering it a drag
	let longPressTimeout: ReturnType<typeof setTimeout> | null = null;
	let longPressTriggered = false;

	// Maximize/restore function
	function toggleMaximize() {
		if (isMaximized) {
			// Restore previous size and position
			DraggableWidth = previousWidth;
			DraggableHeight = previousHeight;
			DraggableX = previousX;
			DraggableY = previousY;
			isMaximized = false;
		} else {
			// Save current state
			previousWidth = DraggableWidth;
			previousHeight = DraggableHeight;
			previousX = DraggableX;
			previousY = DraggableY;
			// Maximize to full viewport
			DraggableWidth = width;
			DraggableHeight = height - 120; // leave space for dock
			DraggableX = 0;
			DraggableY = 0;
			isMaximized = true;
		}
	}

	function recenter() {
		DraggableWidth = defaultWidth;
		DraggableHeight = minHeight;
		DraggableX = width / 2 - DraggableWidth / 2;
		DraggableY = height / 3 - DraggableHeight / 2;
		isMaximized = false;
	}

	// DVD Bounce animation
	let bounceAnimationId: number | null = null;
	let velocityX = 2;
	let velocityY = 2;

	// Inactivity timer for auto-starting DVD bounce
	let inactivityTimer: ReturnType<typeof setTimeout> | null = null;

	let lastWidth = $state(0);
	let lastHeight = $state(0);

	$effect(() => {
		// Only run when width or height actually changes from external source
		if (width === lastWidth && height === lastHeight) return;

		const widthChanged = width !== lastWidth;
		const heightChanged = height !== lastHeight;

		lastWidth = width;
		lastHeight = height;

		// switch to vertical layout on mobile
		if (widthChanged) {
			if (width < breakpoint && DraggableWidth > defaultWidth && !dragging) {
				DraggableWidth = minWidth;
				DraggableHeight = minHeight;
			} else if (width > breakpoint && DraggableWidth < defaultWidth && !dragging) {
				DraggableWidth = defaultWidth;
				DraggableHeight = minHeight;
			}
		}

		// initial positioning (only once)
		if (!initialized && width > 0 && height > 0) {
			DraggableWidth = defaultWidth;
			DraggableX = width / 2 - DraggableWidth / 2;
			DraggableY = height / 3 - DraggableHeight / 2;
			initialized = true;
		}

		// keep window in view while changing window size
		if (widthChanged && DraggableX + DraggableWidth > width) {
			const availableWidth = width - DraggableX;
			if (availableWidth >= minWidth) {
				// Can fit at current position, shrink width
				DraggableWidth = availableWidth;
			} else {
				// Can't fit, move left to fit minWidth
				DraggableX = Math.max(0, width - minWidth);
				DraggableWidth = minWidth;
			}
		}
		if (heightChanged && DraggableY + DraggableHeight > height) {
			const availableHeight = height - DraggableY;
			if (availableHeight >= minHeight) {
				// Can fit at current position, shrink height
				DraggableHeight = availableHeight;
			} else {
				// Can't fit, move up to fit minHeight
				DraggableY = Math.max(0, height - minHeight);
				DraggableHeight = minHeight;
			}
		}
	});

	// Window dragging
	function handleWindowPointerDown(e: PointerEvent) {
		// Check if the maximize button was clicked
		const target = e.target as HTMLElement;
		const maximizeButton = target.closest('[data-window-action="maximize"]');
		if (maximizeButton) {
			toggleMaximize();
			return;
		}
		const minimizeButton = target.closest('[data-window-action="minimize"]');
		console.log(minimizeButton, maximizeButton);
		if (minimizeButton) {
			isMaximized = false;
			toggleMaximize();
			recenter();
			return;
		}
		e.preventDefault();

		// Disable bounce animation when user interacts with window
		if ($screensaverActive && $screensaver !== 'crash') {
			screensaverActive.set(false);
		}

		if (!initialized) return;

		isDraggingWindow = true;
		dragStartX = e.clientX;
		dragStartY = e.clientY;
		initialX = DraggableX;
		initialY = DraggableY;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function handleWindowPointerMove(e: PointerEvent) {
		if (!isDraggingWindow) return;

		const deltaX = e.clientX - dragStartX;
		const deltaY = e.clientY - dragStartY;

		let newX = initialX + deltaX;
		let newY = initialY + deltaY;

		// Apply bounds
		newX = Math.max(0, Math.min(newX, width - DraggableWidth));
		newY = Math.max(0, Math.min(newY, height - DraggableHeight));

		DraggableX = newX;
		DraggableY = newY;
	}

	function handleWindowPointerUp(e: PointerEvent) {
		isDraggingWindow = false;
		(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
	}

	// DVD Bounce animation
	function startDvdBounce() {
		if (bounceAnimationId || $screensaver !== 'dvd') return; // Already running or not selected

		const animate = () => {
			if (!$screensaverActive || $screensaver !== 'dvd') {
				bounceAnimationId = null;
				return;
			}

			// Update position
			DraggableX += velocityX;
			DraggableY += velocityY;

			// Check horizontal bounds and bounce
			if (DraggableX <= 0) {
				DraggableX = 0;
				velocityX = Math.abs(velocityX);
			} else if (DraggableX + DraggableWidth >= width) {
				DraggableX = width - DraggableWidth;
				velocityX = -Math.abs(velocityX);
			}

			// Check vertical bounds and bounce
			if (DraggableY <= 0) {
				DraggableY = 0;
				velocityY = Math.abs(velocityY);
			} else if (DraggableY + DraggableHeight >= height) {
				DraggableY = height - DraggableHeight;
				velocityY = -Math.abs(velocityY);
			}

			bounceAnimationId = requestAnimationFrame(animate);
		};
		debugLog('Starting DVD Bounce');

		bounceAnimationId = requestAnimationFrame(animate);
	}

	$effect(() => {
		if ($screensaverActive && $screensaver === 'dvd') {
			startDvdBounce();
		}

		return () => {
			if (bounceAnimationId) {
				cancelAnimationFrame(bounceAnimationId);
				bounceAnimationId = null;
			}
		};
	});

	$effect(() => {
		const handleFullscreenChange = () => {
			// Wait for the viewport dimensions to update
			setTimeout(recenter, 100);
		};

		document.addEventListener('fullscreenchange', handleFullscreenChange);
		return () => {
			document.removeEventListener('fullscreenchange', handleFullscreenChange);
		};
	});

	// Inactivity timer functions
	function resetInactivityTimer() {
		// Clear existing timer
		if (inactivityTimer) {
			clearTimeout(inactivityTimer);
		}

		// Set new timer to start bounce after inactivity
		inactivityTimer = setTimeout(() => {
			if (!$screensaverActive && $screensaver !== 'none') {
				screensaverActive.set(true);
			}
		}, $inactivityTimeout * 1000);
	}

	// Initialize inactivity timer on mount and add global event listeners
	$effect(() => {
		resetInactivityTimer();

		const handleActivity = () => {
			resetInactivityTimer();
			// Stop bounce animation on any activity
			if ($screensaverActive && $screensaver !== 'crash') {
				screensaverActive.set(false);
			}
		};

		window.addEventListener('mousemove', handleActivity);
		window.addEventListener('click', handleActivity);
		window.addEventListener('scroll', handleActivity);
		window.addEventListener('touchstart', handleActivity);
		// Use document + capture to catch keydown events before stopImmediatePropagation in Command.svelte
		document.addEventListener('keydown', handleActivity, true);

		return () => {
			if (inactivityTimer) {
				clearTimeout(inactivityTimer);
			}
			// Clean up event listeners
			window.removeEventListener('mousemove', handleActivity);
			window.removeEventListener('click', handleActivity);
			window.removeEventListener('scroll', handleActivity);
			window.removeEventListener('touchstart', handleActivity);
			document.removeEventListener('keydown', handleActivity, true);
		};
	});

	// File dragging
	function handleFilePointerDown(fileId: string, fileX: number, fileY: number) {
		return (e: PointerEvent) => {
			// Ignore right-clicks (context menu)
			if (e.button === 2) return;

			e.preventDefault();
			e.stopPropagation();
			draggingFileId = fileId;
			dragStartX = e.clientX;
			dragStartY = e.clientY;
			initialX = fileX;
			initialY = fileY;
			hasDragged = false;
			longPressTriggered = false;

			// Handle long press on touch
			if (e.pointerType === 'touch') {
				longPressTimeout = setTimeout(() => {
					if (!hasDragged) {
						longPressTriggered = true;
						hasDragged = true; // Prevent navigation on up
						const event = new MouseEvent('contextmenu', {
							bubbles: true,
							cancelable: true,
							clientX: e.clientX,
							clientY: e.clientY,
							button: 2
						});
						e.target?.dispatchEvent(event);
					}
				}, 500);
			}

			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		};
	}

	function handleFilePointerMove(e: PointerEvent) {
		if (!draggingFileId) return;

		const deltaX = e.clientX - dragStartX;
		const deltaY = e.clientY - dragStartY;

		// Check if moved beyond threshold
		if (!hasDragged && (Math.abs(deltaX) > dragThreshold || Math.abs(deltaY) > dragThreshold)) {
			hasDragged = true;
			if (longPressTimeout) {
				clearTimeout(longPressTimeout);
				longPressTimeout = null;
			}
		}

		if (hasDragged && !longPressTriggered) {
			let newX = initialX + deltaX;
			let newY = initialY + deltaY;

			// Apply bounds
			newX = Math.max(0, Math.min(newX, width - fileSize));
			newY = Math.max(0, Math.min(newY, height - fileSize));

			updateFilePosition(draggingFileId, newX, newY);
		}
	}

	function handleFilePointerUp(fileData: any) {
		return (e: PointerEvent) => {
			if (longPressTimeout) {
				clearTimeout(longPressTimeout);
				longPressTimeout = null;
			}

			// Only navigate on left-click without drag
			if (!hasDragged && !longPressTriggered && fileData?.href && e.button === 0) {
				// This was a click, not a drag - navigate to the href
				goto(fileData.href);
			}
			draggingFileId = null;
			hasDragged = false;
			longPressTriggered = false;
			(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
		};
	}

	// Window resizing
	function handleResizePointerDown(e: PointerEvent) {
		e.preventDefault();
		e.stopPropagation();
		resizing = true;
		dragging = true;
		dragStartX = e.clientX;
		dragStartY = e.clientY;
		initialX = DraggableWidth;
		initialY = DraggableHeight;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function handleResizePointerMove(e: PointerEvent) {
		if (!resizing) return;

		const deltaX = e.clientX - dragStartX;
		const deltaY = e.clientY - dragStartY;

		let newWidth = initialX + deltaX;
		let newHeight = initialY + deltaY;

		// Apply bounds
		newWidth = Math.max(minWidth, Math.min(newWidth, width - DraggableX));
		newHeight = Math.max(minHeight, Math.min(newHeight, height - DraggableY));

		if (newWidth > defaultWidth) {
			DraggableWidth = newWidth;
		}
		DraggableHeight = newHeight;
	}

	function handleResizePointerUp(e: PointerEvent) {
		resizing = false;
		dragging = false;
		(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
	}
</script>

<div
	class="relative block h-full w-full"
	style={width && height ? `width:${width}px; height:${height}px;` : undefined}
>
	<div
		class={cn('absolute z-30 block', !initialized && 'w-[200px] sm:w-[400px]')}
		style={initialized
			? `left:${DraggableX}px; top:${DraggableY}px; width:${DraggableWidth}px; height:${DraggableHeight}px; user-select: none; touch-action: none;`
			: `left: 50%; top: 33.3333%; transform: translate(-50%, -50%); height:${minHeight}px; user-select: none; touch-action: none;`}
	>
		<Card.Root class="mb-0 block h-full w-full">
			<div
				class="absolute left-0 top-0 block h-10 w-full select-none"
				role="application"
				class:cursor-grab={!isDraggingWindow}
				class:cursor-grabbing={isDraggingWindow}
				onpointerdown={handleWindowPointerDown}
				onpointermove={handleWindowPointerMove}
				onpointerup={handleWindowPointerUp}
				onpointercancel={handleWindowPointerUp}
				ondblclick={recenter}
			>
				<WindowButtons {isMaximized} />
			</div>
			<div class={cn('flex h-full items-center justify-center', className)}>
				{@render children?.()}
			</div>
			<div
				class="absolute bottom-0 right-0 hidden h-8 w-8 cursor-nwse-resize select-none md:block"
				onpointerdown={handleResizePointerDown}
				onpointermove={handleResizePointerMove}
				onpointerup={handleResizePointerUp}
				onpointercancel={handleResizePointerUp}
				role="button"
				tabindex="-1"
				aria-label={i18n.t('window.resize')}
			></div>
		</Card.Root>
	</div>
	{#if $desktopFiles.length > 0}
		{#each $desktopFiles.filter((f) => !f.hidden) as fileItem (fileItem.id)}
			<ContextMenu.Root>
				<ContextMenu.Trigger>
					<div
						transition:fade
						class="absolute z-10 block select-none"
						class:cursor-grabbing={draggingFileId === fileItem.id}
						style="left:{fileItem.x}px; top:{fileItem.y}px; width:{fileSize}px; height:{fileSize}px; user-select: none; touch-action: none;"
						draggable="false"
						onpointerdown={handleFilePointerDown(fileItem.id, fileItem.x || 0, fileItem.y || 0)}
						onpointermove={handleFilePointerMove}
						onpointerup={handleFilePointerUp(fileItem)}
						onpointercancel={handleFilePointerUp(fileItem)}
						ondragstart={(e) => e.preventDefault()}
						role="button"
						tabindex="-1"
						aria-label={i18n.t('desktop.drag_file', { name: fileItem.name || fileItem.id })}
					>
						<File
							name={fileItem.name || fileItem.id}
							href={fileItem.href}
							icon={fileItem.icon}
							size={fileSize}
						/>
					</div>
				</ContextMenu.Trigger>
				<ContextMenu.Content>
					<ContextMenu.Item
						onclick={() => {
							if (fileItem.href) {
								goto(fileItem.href);
							}
						}}
					>
						<FolderOpen class="mr-2 h-4 w-4" />
						{i18n.t('desktop.open')}
					</ContextMenu.Item>
					<ContextMenu.Item
						onclick={() => {
							if (fileItem.href) {
								window.open(fileItem.href, '_blank');
							}
						}}
					>
						<ExternalLink class="mr-2 h-4 w-4" />
						{i18n.t('desktop.open_new_tab')}
					</ContextMenu.Item>
					<ContextMenu.Item
						onclick={() => {
							const newName = prompt(i18n.t('desktop.rename_prompt'), fileItem.name || fileItem.id);
							if (newName !== null) {
								renameFile(fileItem.id, newName);
							}
						}}
					>
						<Pencil class="mr-2 h-4 w-4" />
						{i18n.t('desktop.rename')}
					</ContextMenu.Item>
					<ContextMenu.Sub>
						<ContextMenu.SubTrigger>
							<Palette class="mr-2 h-4 w-4" />
							{i18n.t('desktop.change_icon')}
						</ContextMenu.SubTrigger>
						<ContextMenu.SubContent>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'FolderOpen')}>
								<FolderOpen class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.folder')}
							</ContextMenu.Item>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'File')}>
								<FileIcon class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.file')}
							</ContextMenu.Item>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'FileText')}>
								<FileText class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.text')}
							</ContextMenu.Item>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'Image')}>
								<ImageIcon class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.image')}
							</ContextMenu.Item>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'Music')}>
								<Music class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.music')}
							</ContextMenu.Item>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'Code')}>
								<Code class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.code')}
							</ContextMenu.Item>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'Terminal')}>
								<Terminal class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.terminal')}
							</ContextMenu.Item>
							<ContextMenu.Item onclick={() => updateFileIcon(fileItem.id, 'Settings')}>
								<Settings class="mr-2 h-4 w-4" />
								{i18n.t('desktop.icons.settings')}
							</ContextMenu.Item>
						</ContextMenu.SubContent>
					</ContextMenu.Sub>
					<ContextMenu.Separator />
					<ContextMenu.Item onclick={() => hideFile(fileItem.id)}>
						<Trash2 class="mr-2 h-4 w-4" />
						{i18n.t('desktop.delete')}
					</ContextMenu.Item>
				</ContextMenu.Content>
			</ContextMenu.Root>
		{/each}
	{/if}
</div>
