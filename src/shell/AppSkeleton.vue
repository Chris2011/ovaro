<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { OvSkeleton, OvSkeletonRows } from '@/shared/ui';
import logo from './logo.svg';

/** The app's frame in grey while the workspace and the plugins load: rail, sidebar, top bar and a list. */
const { t } = useI18n();
</script>

<template>
  <div class="fixed inset-0 z-[70] flex bg-base-100" role="status" :aria-label="t('app.loading')" data-testid="app-skeleton">
    <div class="flex w-16 shrink-0 flex-col items-center gap-4 bg-rail py-3">
      <img :src="logo" alt="" class="mb-2 size-8" />
      <OvSkeleton v-for="i in 6" :key="i" class="size-9 bg-rail-active" />
      <OvSkeleton circle class="mt-auto size-8 bg-rail-active" />
    </div>
    <div class="flex w-60 shrink-0 flex-col gap-3 border-r border-base-300 bg-base-200 px-4 py-4 max-md:hidden">
      <OvSkeleton class="mb-2 h-5 w-24" />
      <OvSkeleton v-for="w in ['w-36', 'w-28', 'w-32']" :key="w" class="h-4" :class="w" />
      <OvSkeleton class="mt-4 mb-1 h-3 w-20" />
      <div v-for="w in ['w-32', 'w-40', 'w-24', 'w-36']" :key="w" class="flex items-center gap-2">
        <OvSkeleton class="size-4" />
        <OvSkeleton class="h-4" :class="w" />
      </div>
    </div>
    <div class="flex min-w-0 flex-1 flex-col">
      <div class="flex h-12 shrink-0 items-center gap-3 border-b border-base-300 px-3">
        <OvSkeleton class="h-8 w-full max-w-md" />
        <OvSkeleton circle class="ml-auto size-8" />
      </div>
      <div class="flex flex-col gap-4 px-6 py-5">
        <OvSkeleton class="h-7 w-56" />
        <div class="flex gap-4">
          <OvSkeleton v-for="i in 4" :key="i" class="h-4 w-16" />
        </div>
        <OvSkeleton class="mt-3 h-5 w-32" />
        <OvSkeletonRows :rows="6" />
      </div>
    </div>
  </div>
</template>
