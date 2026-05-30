import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { sql } from '@/lib/db';
import { verifyPassword, signToken } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const { username, password } = await request.json();

    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 });
    }

    const cleanUsername = String(username).trim().toLowerCase();

    // Find user
    const users = await sql`
      SELECT id, username, password_hash FROM screener_users WHERE username = ${cleanUsername} LIMIT 1
    `;

    if (users.length === 0) {
      return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
    }

    const user = users[0];

    // Verify password
    const isPasswordValid = verifyPassword(password, user.password_hash);
    if (!isPasswordValid) {
      return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 });
    }

    // Sign session token (expire in 30 days)
    const expiresAt = Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60;
    const sessionToken = signToken({
      userId: user.id,
      username: user.username,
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
      user: { id: user.id, username: user.username },
    });
  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error during login' },
      { status: 500 }
    );
  }
}
