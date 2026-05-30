import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ success: true, user: null });
    }
    return NextResponse.json({
      success: true,
      user: { id: user.userId, username: user.username },
    });
  } catch (error: any) {
    console.error('Session check error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal Server Error checking session' },
      { status: 500 }
    );
  }
}
