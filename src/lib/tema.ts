export type Tema = "claro" | "escuro";

export const COOKIE_TEMA = "tema";

export const lerTema = (valor?: string): Tema => (valor === "escuro" ? "escuro" : "claro");
