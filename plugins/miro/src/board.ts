/**
 * The id of a board in a link to it (or in the embed code Miro gives out), undefined for anything else. Addresses are
 * always built from the id, so nothing but miro.com can end up in the frame.
 */
export const boardId = (link: string): string | undefined =>
  /(?:^|["'\s])https:\/\/(?:www\.)?miro\.com\/app\/(?:board|live-embed)\/([\w-]+=*)/.exec(link.trim())?.[1];

export const boardUrl = (id: string) => `https://miro.com/app/board/${id}/`;
/** `autoplay`: straight to the board – whoever opens the tab wants to see it, not a start page. */
export const embedUrl = (id: string) => `https://miro.com/app/live-embed/${id}/?autoplay=true`;
