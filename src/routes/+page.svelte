<script lang="ts">
	import { WEBSITE_NAME } from '$lib/config';
	import DraggableWindow from '$lib/components/DraggableWindow.svelte';
	import { screensaverActive } from '$lib/stores/desktop';
	import { screensaver } from '$lib/stores/app';
	import { elementBoundingStore } from '@sveltelegos-blue/svelte-legos';
	import Profile from '$lib/components/Profile.svelte';
	import NowPlaying from '$lib/components/NowPlaying.svelte';
	import { initializeFiles } from '$lib/stores/desktop';
	import { nowPlayingStore } from '$lib/stores/nowplaying';
	import Dock from './Dock.svelte';
	import { onMount, untrack } from 'svelte';
	import { cn } from '$lib/utils';
	import { goto } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import { i18n } from '$lib/i18n/i18n.svelte';

	let element: HTMLElement | null = $state(null);
	let width = $state(0);
	let height = $state(0);

	let nowPlayingY = $state(208); // Initial top-52
	let nowPlayingSide = $state<'left' | 'right'>('right');
	let nowPlayingExpanded = $state(false);
	let isDragging = $state(false);
	let hasDragged = $state(false);
	let lastDragEndTime = 0;
	let startX = 0;
	let startY = 0;

	function handlePointerDown(e: PointerEvent) {
		isDragging = true;
		hasDragged = false;
		startX = e.clientX;
		startY = e.clientY;
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function handlePointerMove(e: PointerEvent) {
		if (!isDragging) return;

		const dx = e.clientX - startX;
		const dy = e.clientY - startY;

		if (!hasDragged && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) {
			hasDragged = true;
		}

		if (hasDragged) {
			// Update Y position with clamping
			const minY = 160;
			const maxY = height - 80;
			nowPlayingY = Math.max(minY, Math.min(e.clientY, maxY));

			// Update side based on horizontal position
			if (e.clientX < width / 2) {
				nowPlayingSide = 'left';
			} else {
				nowPlayingSide = 'right';
			}
		}
	}

	function handlePointerUp(e: PointerEvent) {
		if (isDragging) {
			(e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
			if (hasDragged) {
				lastDragEndTime = Date.now();
				nowPlayingStore.saveToStorage({
					y: nowPlayingY,
					side: nowPlayingSide,
					expanded: nowPlayingExpanded
				});
			}
			isDragging = false;
		}
	}

	function handleClickCapture(e: MouseEvent) {
		// Allow drag gesture to prevent expansion toggle
		if (hasDragged || Date.now() - lastDragEndTime < 100) {
			e.stopPropagation();
			e.preventDefault();
			if (e.type === 'click') {
				hasDragged = false;
			}
			return;
		}

		// Check if click is outside of the expanded area
		const clickX = e.clientX;
		const toggleThreshold = 70;
		const isNearActiveSide =
			(nowPlayingSide === 'left' && clickX < toggleThreshold) ||
			(nowPlayingSide === 'right' && clickX > window.innerWidth - toggleThreshold);

		if (isNearActiveSide) {
			nowPlayingExpanded = !nowPlayingExpanded;
			e.stopPropagation();
			e.preventDefault();
		} else {
			goto('/playlists?current');
			e.stopPropagation();
			e.preventDefault();
		}
	}

	$effect(() => {
		if (element) {
			const store = elementBoundingStore(element);
			const unsubscribe = store.subscribe((rect) => {
				width = rect.width;
				height = rect.height;
			});
			return unsubscribe;
		}
	});

	// Initialize state from storage on mount
	onMount(() => {
		initializeFiles();
		nowPlayingStore.loadFromStorage();

		const onboardingComplete = localStorage.getItem('onboardingComplete');
		if (!onboardingComplete) {
			const duration = 10 * 1000; // 10 seconds
			const timer = setTimeout(() => {
				toast(i18n.t('onboarding.notification'), {
					action: {
						label: i18n.t('onboarding.notification_link'),
						onClick: () => goto('/onboarding')
					},
					duration
				});
			}, duration);
			return () => {
				clearTimeout(timer);
			};
		}

		// Subscribe to store changes to sync local state
		const unsubscribe = nowPlayingStore.subscribe((state) => {
			nowPlayingY = state.y;
			nowPlayingSide = state.side;
			nowPlayingExpanded = state.expanded;
		});

		return unsubscribe;
	});

	$effect(() => {
		// Save state whenever expansion changes
		const isExpanded = nowPlayingExpanded;
		untrack(() => {
			nowPlayingStore.saveToStorage({
				y: nowPlayingY,
				side: nowPlayingSide,
				expanded: isExpanded
			});
		});
	});
</script>

<svelte:head>
	<meta name="description" content={WEBSITE_NAME + ' Desktop'} />
</svelte:head>

<section class="h-full w-full" bind:this={element}>
	{#if $screensaverActive && $screensaver === 'playlists'}
		{#await import('$lib/components/PlaylistScreensaver.svelte') then { default: PlaylistScreensaver }}
			<PlaylistScreensaver />
		{/await}
	{/if}

	<DraggableWindow {width} {height} class="flex flex-col items-center justify-center gap-4 p-4">
		<Profile />
	</DraggableWindow>

	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<div
		data-testid="now-playing-wrapper"
		class={cn('fixed z-40 touch-none select-none', isDragging ? 'cursor-grabbing' : 'cursor-grab')}
		style="top: {nowPlayingY}px; {nowPlayingSide}: 0; transform: translateY(-50%);"
		onpointerdown={handlePointerDown}
		onpointermove={handlePointerMove}
		onpointerup={handlePointerUp}
		onpointercancel={handlePointerUp}
		onclickcapture={handleClickCapture}
	>
		<NowPlaying side={nowPlayingSide} bind:expanded={nowPlayingExpanded} />
	</div>

	<Dock />
</section>
