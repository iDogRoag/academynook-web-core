import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ message: 'Users retrieved. (Stub)' });
}

export async function POST(request: Request) {
  return NextResponse.json({ message: 'User created. (Stub)' });
}
