import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { albums, db } from "@portfolio/db";
import { constantTimeEqual, parseCookieValue } from "@/lib/auth";
import {
  ALBUM_ACCESS_COOKIE,
  createUnlockedAlbumsCookieValue,
  getAlbumAccessCookieOptions,
} from "@/lib/album-access";

const UnlockSchema = z.object({
  password: z.string().max(120).optional(),
  shareToken: z.string().max(120).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;

  try {
    const body = UnlockSchema.parse(await req.json());
    const [album] = await db
      .select({
        id: albums.id,
        isPrivate: albums.isPrivate,
        accessPassword: albums.accessPassword,
        shareToken: albums.shareToken,
      })
      .from(albums)
      .where(eq(albums.slug, slug))
      .limit(1);

    if (!album) {
      return NextResponse.json({ error: "Álbum não encontrado" }, { status: 404 });
    }

    if (!album.isPrivate) {
      return NextResponse.json({ ok: true });
    }

    const tokenMatches = Boolean(
      album.shareToken &&
        body.shareToken &&
        constantTimeEqual(body.shareToken.trim(), album.shareToken)
    );

    const passwordMatches = Boolean(
      album.accessPassword &&
        body.password &&
        constantTimeEqual(body.password.trim(), album.accessPassword.trim())
    );

    if (!tokenMatches && !passwordMatches) {
      return NextResponse.json(
        {
          error: body.shareToken
            ? "Link de acesso inválido ou expirado."
            : "Senha incorreta. Tente novamente.",
        },
        { status: 401 }
      );
    }

    const existingCookie = parseCookieValue(
      req.headers.get("cookie"),
      ALBUM_ACCESS_COOKIE
    );
    const cookieValue = await createUnlockedAlbumsCookieValue(
      existingCookie,
      album.id
    );

    const res = NextResponse.json({ ok: true });
    res.cookies.set({
      ...getAlbumAccessCookieOptions(),
      value: cookieValue,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Requisição inválida" },
      { status: 400 }
    );
  }
}
