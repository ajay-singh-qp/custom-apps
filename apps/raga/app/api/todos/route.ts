import { db } from "@/db";
import { todos } from "@/db/schema";
import { NextRequest, NextResponse } from "next/server";

// GET /api/todos - Get all todos
export async function GET() {
  try {
    const allTodos = await db.select().from(todos);
    return NextResponse.json(allTodos, { status: 200 });
  } catch (error) {
    console.error("Error fetching todos:", error);
    return NextResponse.json(
      { error: "Failed to fetch todos" },
      { status: 500 }
    );
  }
}

// POST /api/todos - Create a new todo
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, description } = body;

    if (!title || typeof title !== "string") {
      return NextResponse.json(
        { error: "Title is required and must be a string" },
        { status: 400 }
      );
    }

    const newTodo = await db
      .insert(todos)
      .values({
        title: title.trim(),
        description: description ? String(description).trim() : null,
        completed: false,
      })
      .returning();

    return NextResponse.json(newTodo[0], { status: 201 });
  } catch (error) {
    console.error("Error creating todo:", error);
    return NextResponse.json(
      { error: "Failed to create todo" },
      { status: 500 }
    );
  }
}
