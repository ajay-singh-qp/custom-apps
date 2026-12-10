"use client";

import { FormEvent, useState } from "react";
import { useTodos } from "@/lib/hooks/useTodos";
import styles from "./TodoList.module.css";

export function TodoList() {
  const { todos, loading, error, addTodo, deleteTodo, toggleTodo } = useTodos();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleAddTodo = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) return;

    try {
      setSubmitting(true);
      await addTodo(title, description || undefined);
      setTitle("");
      setDescription("");
    } catch (err) {
      console.error("Failed to add todo:", err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTodo = async (id: number) => {
    try {
      await deleteTodo(id);
    } catch (err) {
      console.error("Failed to delete todo:", err);
    }
  };

  const handleToggleTodo = async (id: number, completed: boolean) => {
    try {
      await toggleTodo(id, completed);
    } catch (err) {
      console.error("Failed to toggle todo:", err);
    }
  };

  if (loading && todos.length === 0) {
    return (
      <div className={styles.container}>
        <div className={styles.loading}>Loading todos...</div>
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <h2 className={styles.title}>My Todos</h2>

      {error && <div className={styles.error}>Error: {error}</div>}

      <form onSubmit={handleAddTodo} className={styles.form}>
        <div className={styles.inputGroup}>
          <input
            type="text"
            placeholder="Todo title..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={submitting}
            required
            className={styles.input}
          />
          <input
            type="text"
            placeholder="Description (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={submitting}
            className={styles.input}
          />
        </div>
        <button
          type="submit"
          disabled={submitting || !title.trim()}
          className={styles.button}
        >
          {submitting ? "Adding..." : "Add Todo"}
        </button>
      </form>

      <div className={styles.todoList}>
        {todos.length === 0 ? (
          <div className={styles.emptyState}>
            No todos yet. Create one to get started!
          </div>
        ) : (
          todos.map((todo) => (
            <div
              key={todo.id}
              className={`${styles.todoItem} ${
                todo.completed ? styles.completed : ""
              }`}
            >
              <button
                onClick={() => handleToggleTodo(todo.id, todo.completed)}
                className={`${styles.checkButton} ${
                  todo.completed ? styles.completed : ""
                }`}
                title={
                  todo.completed
                    ? "Mark as incomplete"
                    : "Mark as complete"
                }
              >
                ✓
              </button>

              <div className={styles.todoContent}>
                <div
                  className={`${styles.todoTitle} ${
                    todo.completed ? styles.completed : ""
                  }`}
                >
                  {todo.title}
                </div>
                {todo.description && (
                  <div
                    className={`${styles.todoDescription} ${
                      todo.completed ? styles.completed : ""
                    }`}
                  >
                    {todo.description}
                  </div>
                )}
              </div>

              <button
                onClick={() => handleDeleteTodo(todo.id)}
                className={styles.deleteButton}
                title="Delete todo"
              >
                ✕
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
