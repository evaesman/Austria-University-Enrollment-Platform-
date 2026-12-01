"use client";
import { LogOut, UserCircle } from "lucide-react";
import { signOutAction } from "@/server/account/sign-out-action";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Link } from "@/i18n/navigation";

export function UserMenu({ name, roleLabel, signOutLabel, links }: { name: string; roleLabel: string; signOutLabel: string; links?: { href: string; label: string }[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={name} data-testid="user-menu">
          <UserCircle className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>
          <span className="block font-medium text-foreground">{name}</span>
          <span data-testid="user-role">{roleLabel}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {links?.map((l) => (
          <DropdownMenuItem key={l.href} asChild>
            <Link href={l.href}>{l.label}</Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={() => void signOutAction()} data-testid="sign-out">
          <LogOut className="size-4" aria-hidden />
          {signOutLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
