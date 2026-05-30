import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

export async function POST() {
  try {
    const cookieStore = await cookies();
    
    // Clear session cookie
    cookieStore.set({
      name: 'screener_session',
      value: '',
      httpOnly: true,
      path: '/',
      maxAge: 0, // Immediately delete
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Logout error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error during logout' },
      { status: 500 }
    );
  }
}
