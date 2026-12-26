import { Button } from "@chakra-ui/react"

type AddMinusButtonsProps = {
  onAddClick: () => void;
  onMinusClick: () => void;
}

// @spec SHELL-CTRL-001
export const AddMinusButtons = ({ onAddClick, onMinusClick }: AddMinusButtonsProps) => {
  return (
    <>
      <Button onClick={onAddClick}>+</Button>
      <Button onClick={onMinusClick}>−</Button>
    </>
  )
}