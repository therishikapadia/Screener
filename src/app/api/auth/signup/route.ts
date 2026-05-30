import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { sql } from '@/lib/db';
import { hashPassword, signToken } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const { username, password } = await request.json();

    if (!username || !password || String(username).trim().length < 3 || String(password).length < 6) {
      return NextResponse.json(
        { error: 'Username must be at least 3 chars and password at least 6 chars' },
        { status: 400 }
      );
    }

    const cleanUsername = String(username).trim().toLowerCase();

    // Check if user already exists
    const existingUsers = await sql`
      SELECT id FROM screener_users WHERE username = ${cleanUsername} LIMIT 1
    `;

    if (existingUsers.length > 0) {
      return NextResponse.json({ error: 'Username is already taken' }, { status: 400 });
    }

    // Hash password & insert user
    const passwordHash = hashPassword(password);
    const result = await sql`
      INSERT INTO screener_users (username, password_hash)
      VALUES (${cleanUsername}, ${passwordHash})
      RETURNING id, username
    `;

    const newUser = result[0];

    // Sign session token (expire in 30 days)
    const expiresAt = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60;
    const sessionToken = signToken({
      userId: newUser.id,
      username: newUser.username,
      exp: expiresAt,
    });

    // Set cookie
    const cookieStore = await cookies();
    cookieStore.set({
      name: 'screener_session',
      value: sessionToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60, // 30 days in seconds
    });

    return NextResponse.json({
      success: true,
      user: { id: newUser.id, username: newUser.username },
    });
  } catch (error: any) {
    console.error('Signup error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error during registration' },
      { status: 500 }
    );
  }
}
