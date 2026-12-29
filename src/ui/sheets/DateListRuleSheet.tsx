import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  TimePicker,
  TimePickerContent,
  TimePickerInput,
} from "@/components/reui/time-picker";
import { DAYS_OF_WEEK_JA, type DateListRule, type DayOfWeekJa } from "../../shared";

interface DateListRuleSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: DateListRule | null;
  onSubmit: (rule: DateListRule) => void;
}

/**
 * 時間絞り込みの既定値ルールを追加・編集するための Sheet コンポーネント
 * 時間入力にはアプリ本体と同一の TimePicker コンポーネントを使用する
 * @param props Sheet 開閉状態・編集対象・送信コールバック
 */
export function DateListRuleSheet({
  open,
  onOpenChange,
  initialData,
  onSubmit,
}: DateListRuleSheetProps) {
  const [mode, setMode] = useState<"range" | "days">("range");
  const [startDayOfWeek, setStartDayOfWeek] = useState<DayOfWeekJa>("日");
  const [endDayOfWeek, setEndDayOfWeek] = useState<DayOfWeekJa>("土");
  const [days, setDays] = useState<DayOfWeekJa[]>(["月", "火", "水", "木", "金"]);
  const [startTime, setStartTime] = useState("00:00");
  const [endTime, setEndTime] = useState("01:00");

  useEffect(() => {
    if (open) {
      setMode(initialData?.mode ?? "range");
      setStartDayOfWeek(initialData?.startDayOfWeek ?? "日");
      setEndDayOfWeek(initialData?.endDayOfWeek ?? "土");
      setDays(initialData?.days.length ? [...initialData.days] : ["月", "火", "水", "木", "金"]);
      setStartTime(initialData?.startTime ?? "00:00");
      setEndTime(initialData?.endTime ?? "01:00");
    }
  }, [open, initialData]);

  /**
   * 個別曜日トグルの ON/OFF を切り替える
   * @param day 対象曜日
   */
  const toggleDay = (day: DayOfWeekJa) => {
    setDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  /**
   * 入力値を検証して親コンポーネントへ返す
   * @param event フォーム送信イベント
   */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mode === "days" && days.length === 0) {
      toast.error("対象曜日を1つ以上選択してください");
      return;
    }
    if (!startTime || !endTime) {
      toast.error("開始時刻と終了時刻を入力してください");
      return;
    }

    onSubmit({
      mode,
      startDayOfWeek,
      endDayOfWeek,
      days: DAYS_OF_WEEK_JA.filter((d) => days.includes(d)),
      startTime,
      endTime,
    });
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="flex flex-col w-screen sm:w-150 max-sm:border-none"
        aria-describedby={undefined}
      >
        <SheetHeader>
          <SheetTitle>
            {initialData ? "時間絞り込みルールを編集" : "時間絞り込みルールを追加"}
          </SheetTitle>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            <Field>
              <FieldLabel>曜日指定方法</FieldLabel>
              <Select value={mode} onValueChange={(v) => setMode(v as "range" | "days")}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    <SelectItem value="range">曜日範囲（例: 日曜～土曜）</SelectItem>
                    <SelectItem value="days">曜日を個別に選択</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            {mode === "range" ? (
              <div className="grid grid-cols-2 gap-4">
                <Field>
                  <FieldLabel>開始曜日</FieldLabel>
                  <Select
                    value={startDayOfWeek}
                    onValueChange={(v) => setStartDayOfWeek(v as DayOfWeekJa)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {DAYS_OF_WEEK_JA.map((day) => (
                          <SelectItem key={day} value={day}>
                            {day}曜
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                <Field>
                  <FieldLabel>終了曜日</FieldLabel>
                  <Select
                    value={endDayOfWeek}
                    onValueChange={(v) => setEndDayOfWeek(v as DayOfWeekJa)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      <SelectGroup>
                        {DAYS_OF_WEEK_JA.map((day) => (
                          <SelectItem key={day} value={day}>
                            {day}曜
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            ) : (
              <Field>
                <FieldLabel>対象曜日</FieldLabel>
                <div className="flex flex-wrap gap-2">
                  {DAYS_OF_WEEK_JA.map((day) => (
                    <Toggle
                      key={day}
                      variant="outline"
                      pressed={days.includes(day)}
                      onPressedChange={() => toggleDay(day)}
                    >
                      {day}曜
                    </Toggle>
                  ))}
                </div>
              </Field>
            )}

            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="sheet-date-start">開始時刻</FieldLabel>
                <TimePicker
                  id="sheet-date-start"
                  minuteStep={1}
                  value={startTime || null}
                  onValueChange={(val) => setStartTime(val || "")}
                >
                  <TimePickerInput required />
                  <TimePickerContent align="start" />
                </TimePicker>
              </Field>

              <Field>
                <FieldLabel htmlFor="sheet-date-end">終了時刻</FieldLabel>
                <TimePicker
                  id="sheet-date-end"
                  minuteStep={1}
                  value={endTime || null}
                  onValueChange={(val) => setEndTime(val || "")}
                >
                  <TimePickerInput required />
                  <TimePickerContent align="end" />
                </TimePicker>
              </Field>
            </div>
          </div>

          <SheetFooter>
            <div className="flex justify-end gap-2 w-full">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                キャンセル
              </Button>
              <Button type="submit">{initialData ? "保存" : "追加"}</Button>
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
