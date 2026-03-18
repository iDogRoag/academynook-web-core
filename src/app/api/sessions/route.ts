import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ message: 'Sessions retrieved. (Stub)' });
}

export async function POST(request: Request) {
  return NextResponse.json({ message: 'Session created. (Stub)' });
}
