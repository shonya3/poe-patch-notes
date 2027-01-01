export const commentsText = {
  en: {
    heading: "Comments",
    empty: "No comments yet.",
    loadMore: "Load more comments",
    loading: "Loading…",
    retry: "Try again",
    loadFailed: "Couldn't load comments.",
    deletedAuthor: "Deleted user",
    deletedComment: "This comment was deleted.",
    staff: "Staff",
    collapseReplies: "Collapse replies",
    expandReplies: "Expand replies",
    votes: (count: number) => `${count} ${count === 1 ? "vote" : "votes"}`,
  },
  ru: {
    heading: "Комментарии",
    empty: "Комментариев пока нет.",
    loadMore: "Показать ещё комментарии",
    loading: "Загрузка…",
    retry: "Повторить",
    loadFailed: "Не удалось загрузить комментарии.",
    deletedAuthor: "Удалённый пользователь",
    deletedComment: "Комментарий удалён.",
    staff: "Разработчик",
    collapseReplies: "Свернуть ответы",
    expandReplies: "Развернуть ответы",
    votes: (count: number) => `Голосов: ${count}`,
  },
} as const;

export type CommentsLang = keyof typeof commentsText;
